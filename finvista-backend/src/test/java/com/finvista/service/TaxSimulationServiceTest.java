package com.finvista.service;

import com.fasterxml.jackson.databind.*;
import com.finvista.dto.TaxSimulationRequest;
import com.finvista.dto.TaxSimulationRequest.*;
import com.finvista.integration.tributos.TaxCalculatorGateway;
import jakarta.validation.Validation;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.*;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class TaxSimulationServiceTest {

    ObjectMapper json = new ObjectMapper();

    static class FakeGateway extends TaxCalculatorGateway {

        Reply reply;
        int calls;
        boolean sn;

        FakeGateway() {
            super(new ObjectMapper(), "http://127.0.0.1:8083", "http://127.0.0.1:8084");
        }

        @Override
        public Reply calcular(boolean value, JsonNode payload) {
            calls++;
            sn = value;
            return reply;
        }
    }
    FakeGateway gateway = new FakeGateway();
    TaxSimulationService service = new TaxSimulationService(json, gateway, true);

    TaxSimulationRequest regular(int year) {
        return new TaxSimulationRequest(Regime.REGULAR, LocalDate.of(year, 3, 15), 55, new BigDecimal("1000.00"),
                "000001", "10063021", null, "RS", 4314902, "000", year >= 2027 ? new Aliquotas(new BigDecimal("8.8"), new BigDecimal("0.05"), new BigDecimal("0.05")) : null,
                null, null, null, true);
    }

    TaxSimulationRequest simples(int doc) {
        return new TaxSimulationRequest(Regime.SIMPLES, LocalDate.of(2027, 3, 15), doc, new BigDecimal("10000.00"),
                "000001", null, null, null, null, null, null, doc == 91 ? "07" : "01", null,
                new LinhaSimples(doc == 55 ? new Par("1.1612000000000000000000000001", "0.0129") : null, null,
                        doc == 91 ? new Par("2.2154", "0.0257") : null, null, null), true);
    }

    void respond(String body) throws Exception {
        gateway.reply = new TaxCalculatorGateway.Reply(json.readTree(body), "1.0.2", "2026112501");
    }

    @Test
    void regularPayloadPreservesFiscalDateAndNominalRates() {
        var p = service.payload(regular(2027), "id");
        assertEquals("2027-03-15T12:00:00-03:00", p.path("dhFatoGerador").asText());
        assertEquals(55, p.path("tpDoc").asInt());
        assertEquals("1.0.0", p.path("versao").asText());
        assertEquals(new BigDecimal("8.8"), p.at("/itens/0/aliquotasNominais/cbs").decimalValue());
        assertFalse(service.payload(regular(2026), "id").at("/itens/0").has("aliquotasNominais"));
    }

    @Test
    void noGuessedTotalsWhenCalculationHasItemErrors() throws Exception {
        respond("""
            {"objetos":[{"nObj":1,"estadoItem":"INCONSISTENCIA_ENTRADA","erros":[{"code":"REG-011","detail":"Classificação incompatível"}]}],"total":{}}
            """);
        var r = service.simular(7L, regular(2027));
        assertEquals("NAO_CALCULADO", r.estado());
        assertNull(r.cbs());
        assertNull(r.ibs());
        assertNull(r.total());
        assertEquals(7L, r.empresaId());
        assertEquals("REG-011", r.detalhes().at("/objetos/0/erros/0/code").asText());
    }

    @Test
    void regularTotalsAreReadFromOfficialEnvelope() throws Exception {
        respond("""
            {"objetos":[{"nObj":1,"estadoItem":"CALCULO_SIMULADO"}],"total":{"tribCalc":{"IBSCBSTot":{"gCBS":{"vCBS":"88.00"},"gIBS":{"vIBS":"1.00"}}}}}
            """);
        var r = service.simular(7L, regular(2027));
        assertEquals("ESTIMATIVA", r.estado());
        assertEquals(new BigDecimal("89.00"), r.total());
        assertEquals("1.0.2", r.versaoApp());
        assertEquals("2026112501", r.versaoBase());
    }

    @Test
    void simplesUsesCurrentNonAssistedContractAndPreservesDecimalText() {
        var p = service.payload(simples(55), "id");
        assertEquals("3.0.0", p.path("versao").asText());
        assertEquals("1", p.path("CRT").asText());
        assertFalse(p.has("opSimpNac"));
        assertEquals("1.1612000000000000000000000001", p.at("/aliquotasEfetivas/anexoI/pCBSSN").asText());
        assertEquals("0.00", p.at("/itens/0/valorImpostoSeletivo").asText());
        assertFalse(p.has("municipio"));
    }

    @Test
    void simplesServiceUsesNfseRegimeInsteadOfCrt() {
        var p = service.payload(simples(91), "id");
        assertFalse(p.has("CRT"));
        assertEquals("3", p.path("opSimpNac").asText());
        assertEquals("1", p.path("regApIBSCBSSN").asText());
        assertEquals("1", p.at("/itens/0/tpRetISSQN").asText());
        assertFalse(p.at("/itens/0").has("valorImpostoSeletivo"));
    }

    @Test
    void simplesTotalsUseSnNamesAndZeroIsValid() throws Exception {
        respond("""
            {"objetos":[{"nObj":1,"estadoItem":"CALCULADO"}],"total":{"vCBSSNtot":"0.00","vIBSSNtot":"0.00","totalIs":"0.00"}}
            """);
        assertEquals(new BigDecimal("0.00"), service.simular(2L, simples(91)).total());
        assertTrue(gateway.sn);
    }

    @Test
    void absentNegativeOrNonNumericTotalsAreNotTreatedAsZero() throws Exception {
        for (String v : new String[]{"null", "\"x\"", "\"-1.00\"", "\"2.001\""}) {
            respond("{\"objetos\":[{\"nObj\":1,\"estadoItem\":\"CALCULADO\"}],\"total\":{\"vCBSSNtot\":" + v + ",\"vIBSSNtot\":\"0.00\"}}");
            var e = assertThrows(ResponseStatusException.class, () -> service.simular(7L, simples(91)));
            assertEquals(502, e.getStatusCode().value());
        }
    }

    @Test
    void resultWithUnexpectedSelectiveTaxIsRejected() throws Exception {
        respond("""
            {"objetos":[{"nObj":1,"estadoItem":"CALCULADO"}],"total":{"vCBSSNtot":"2.00","vIBSSNtot":"1.00","totalIs":"5.00"}}
            """);
        assertEquals(502, assertThrows(ResponseStatusException.class, () -> service.simular(7L, simples(91))).getStatusCode().value());
    }

    @Test
    void disabledFeatureDoesNotCallCalculator() {
        assertEquals(503, assertThrows(ResponseStatusException.class, () -> new TaxSimulationService(json, gateway, false).simular(7L, regular(2027))).getStatusCode().value());
        assertEquals(0, gateway.calls);
    }

    @Test
    void unsupportedDocumentAndMissingNominalRatesAreRejectedBeforeHttp() {
        var r = regular(2027);
        var badDoc = new TaxSimulationRequest(r.regime(), r.data(), 57, r.baseCalculo(), r.classificacao(), r.ncm(), null, r.uf(), r.municipio(), r.cst(), r.aliquotas(), null, null, null, true);
        assertThrows(ResponseStatusException.class, () -> service.simular(7L, badDoc));
        var noRates = new TaxSimulationRequest(r.regime(), r.data(), 55, r.baseCalculo(), r.classificacao(), r.ncm(), null, r.uf(), r.municipio(), r.cst(), null, null, null, null, true);
        assertThrows(ResponseStatusException.class, () -> service.simular(7L, noRates));
        assertEquals(0, gateway.calls);
    }

    @Test
    void validationAcceptsLongDecimalRatesButRejectsExponentsAndNegativeValues() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            assertTrue(validator.validate(simples(55)).isEmpty());
            assertFalse(validator.validate(new Par("1e-2", "0.01")).isEmpty());
            assertFalse(validator.validate(new Par("-1", "0")).isEmpty());
            assertTrue(validator.validate(new Par("0.0000000000000000000000000000000001", "0")).isEmpty());
        }
    }
}
