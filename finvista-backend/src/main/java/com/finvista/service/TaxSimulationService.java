package com.finvista.service;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.finvista.dto.TaxSimulationRequest;
import com.finvista.integration.tributos.TaxCalculatorGateway;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TaxSimulationService {
    public record Result(Long empresaId,String id,Instant calculadoEm,String regime,String estado,
        BigDecimal cbs,BigDecimal ibs,BigDecimal total,String versaoApp,String versaoBase,
        TaxSimulationRequest entrada,JsonNode detalhes,List<String> avisos) {}
    private final ObjectMapper json;
    private final TaxCalculatorGateway gateway;
    private final boolean enabled;
    public TaxSimulationService(ObjectMapper json,TaxCalculatorGateway gateway,
        @Value("${finvista.tributos.enabled:false}") boolean enabled) {
        this.json=json;this.gateway=gateway;this.enabled=enabled;
    }
    public boolean habilitada() {return enabled;}
    public Result simular(Long empresa,TaxSimulationRequest r) {
        if(!enabled) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Simulação local desativada. Configure FINVISTA_TRIBUTOS_ENABLED=true no backend.");
        validar(r);
        String id=UUID.randomUUID().toString();
        boolean sn=r.regime()==TaxSimulationRequest.Regime.SIMPLES;
        var reply=gateway.calcular(sn,payload(r,id));
        var body=reply.body();var items=body.path("objetos");
        if(!items.isArray()||items.size()!=1||items.get(0).path("nObj").asInt(-1)!=1) throw incompatible();
        var item=items.get(0);String state=item.path("estadoItem").asText("");
        boolean ok=Set.of("CALCULADO","CALCULO_SIMULADO").contains(state);
        BigDecimal cbs=null,ibs=null,total=null;
        if(ok) {
            if(item.path("erros").isArray()&&!item.path("erros").isEmpty()) throw incompatible();
            cbs=money(body,sn?"/total/vCBSSNtot":"/total/tribCalc/IBSCBSTot/gCBS/vCBS");
            ibs=money(body,sn?"/total/vIBSSNtot":"/total/tribCalc/IBSCBSTot/gIBS/vIBS");
            // O formulário cobre apenas operação sem IS. Resultado com IS não é apresentado como CBS/IBS completo.
            var is=body.at(sn?"/total/totalIs":"/total/tribCalc/ISTot/vIS");
            if(!is.isMissingNode()&&!is.isNull()&&moneyValue(is).signum()!=0) throw incompatible();
            total=cbs.add(ibs);
        } else if(state.isBlank()) throw incompatible();
        var notices=new ArrayList<String>();
        notices.add("Estimativa de CBS e IBS para o cenário informado; não representa DAS completo nem imposto efetivamente pago.");
        notices.add("Não inclui IS, outros tributos, créditos, retenções, compras governamentais ou apuração mensal.");
        if(!ok) notices.add("A operação não foi calculada. Confira os motivos nos detalhes; totais não foram usados.");
        if("não informada".equals(reply.appVersion())||"não informada".equals(reply.dbVersion()))
            notices.add("A instalação não informou todas as versões; confira a calculadora antes de usar o resultado.");
        return new Result(empresa,id,Instant.now(),r.regime().name(),ok?"ESTIMATIVA":"NAO_CALCULADO",cbs,ibs,total,
            reply.appVersion(),reply.dbVersion(),r,body,List.copyOf(notices));
    }
    void validar(TaxSimulationRequest r) {
        if(!r.escopoConfirmado()) bad("Confirme o enquadramento da operação.");
        if(r.data()==null||r.data().getYear()<2026||r.data().getYear()>2100) bad("Informe uma data de 2026 a 2100, coberta pelas tabelas da calculadora.");
        if(!Set.of(55,65,91).contains(r.documento())) bad("Documento não atendido nesta etapa.");
        if(r.ncm()!=null&&r.nbs()!=null) bad("Informe NCM ou NBS, nunca ambos.");
        if(r.regime()==TaxSimulationRequest.Regime.REGULAR) {
            if(r.uf()==null||!Set.of("AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO").contains(r.uf())||r.municipio()==null||r.cst()==null) bad("Informe UF, município IBGE e CST.");
            if(r.documento()==91?r.nbs()==null:r.ncm()==null) bad("Informe NBS para serviço ou NCM para mercadoria.");
            if(r.data().getYear()>=2027 && r.aliquotas()==null) bad("A partir de 2027, informe as três alíquotas nominais do cenário.");
            if(r.data().getYear()<2027 && r.aliquotas()!=null) bad("Em 2026, a calculadora utiliza as alíquotas da sua base; não informe alíquotas nominais.");
            if(r.simples()!=null||r.atividade()!=null||r.fatorR()!=null) bad("Campos do Simples não se aplicam ao regime regular.");
        } else {
            if(r.data().getYear()<2027) bad("Nesta etapa, o Simples Nacional aceita cenários a partir de 2027.");
            if(r.atividade()==null||r.simples()==null) bad("Informe a atividade e a linha de alíquotas efetivas do período.");
            if("09".equals(r.atividade()) && r.fatorR()==null) bad("Informe a condição do fator R da atividade 09.");
            if(r.aliquotas()!=null||r.cst()!=null||r.uf()!=null||r.municipio()!=null) bad("Campos do regime regular não se aplicam ao Simples.");
            var line=r.simples();boolean found=false;
            for(var pair:Arrays.asList(line.anexoI(),line.anexoII(),line.anexoIII(),line.anexoIV(),line.anexoV())) if(pair!=null) {
                found=true;
                try {if(new BigDecimal(pair.pCBSSN()).compareTo(new BigDecimal("100"))>0||new BigDecimal(pair.pIBSSN()).compareTo(new BigDecimal("100"))>0) bad("Alíquotas devem estar entre 0 e 100%.");}
                catch(NumberFormatException e){bad("Alíquota inválida.");}
            }
            if(!found) bad("Preencha ao menos o anexo utilizado pela atividade. A calculadora valida a correspondência.");
        }
    }
    ObjectNode payload(TaxSimulationRequest r,String id) {
        var root=json.createObjectNode();root.put("id",id);
        boolean sn=r.regime()==TaxSimulationRequest.Regime.SIMPLES;
        root.put("versao",sn?"3.0.0":"1.0.0");
        var item=root.putArray("itens").addObject();item.put("numero",1);item.put("cClassTrib",r.classificacao());
        if(r.ncm()!=null)item.put("ncm",r.ncm());if(r.nbs()!=null)item.put("nbs",r.nbs());
        if(sn) {
            root.put("data",r.data().toString());root.put("tpDoc",r.documento().toString());
            if(r.documento()==91) {root.put("opSimpNac","3");root.put("regApIBSCBSSN","1");root.put("regApTribSN","1");item.put("tribISSQN","1");item.put("tpRetISSQN","1");}
            else {root.put("CRT","1");item.put("valorImpostoSeletivo","0.00");}
            var line=json.valueToTree(r.simples());var out=root.putObject("aliquotasEfetivas");
            line.fields().forEachRemaining(e->{if(!e.getValue().isNull())out.set(e.getKey(),e.getValue());});
            out.put("impedimentoSublimite",false);if(r.fatorR()!=null)out.put("fatorR",r.fatorR());
            item.put("cAtivSN",r.atividade());item.put("baseCalculo",r.baseCalculo().toPlainString());
        } else {
            root.put("dhFatoGerador",r.data().atTime(12,0).atZone(ZoneId.of("America/Sao_Paulo")).toOffsetDateTime().format(java.time.format.DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm:ssXXX")));
            root.put("uf",r.uf());root.put("municipio",r.municipio());root.put("tpDoc",r.documento());
            item.put("cst",r.cst());item.put("baseCalculo",r.baseCalculo());
            if(r.aliquotas()!=null)item.set("aliquotasNominais",json.valueToTree(r.aliquotas()));
        }
        return root;
    }
    private static BigDecimal money(JsonNode root,String pointer) {return moneyValue(root.at(pointer));}
    private static BigDecimal moneyValue(JsonNode n) {
        if(!n.isTextual()&&!n.isNumber()) throw incompatible();
        try {
            var value=new BigDecimal(n.asText());
            if(value.signum()<0||value.scale()>2||value.precision()>20) throw incompatible();
            return value;
        }catch(NumberFormatException e){throw incompatible();}
    }
    private static void bad(String message) {throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,message);}
    private static ResponseStatusException incompatible() {return new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Resposta incompatível da calculadora. Nenhum total foi considerado.");}
}
