package com.finvista.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;

public record TaxSimulationRequest(
        @NotNull
        Regime regime,
        @NotNull
        LocalDate data,
        @NotNull
        @Min(55)
        @Max(91)
        Integer documento,
        @NotNull
        @DecimalMin("0.01")
        @Digits(integer = 13, fraction = 2)
        BigDecimal baseCalculo,
        @NotBlank
        @Pattern(regexp = "[0-9]{6}")
        String classificacao,
        @Pattern(regexp = "[0-9]{8}")
        String ncm,
        @Pattern(regexp = "[0-9]{9}")
        String nbs,
        @Pattern(regexp = "[A-Z]{2}")
        String uf,
        @Min(1000000)
        @Max(9999999)
        Integer municipio,
        @Pattern(regexp = "[0-9]{3}")
        String cst,
        @Valid
        Aliquotas aliquotas,
        @Pattern(regexp = "[0-9]{2}")
        String atividade,
        Boolean fatorR,
        @Valid
        LinhaSimples simples,
        @AssertTrue(message = "Confirme o enquadramento da operação no escopo desta simulação.")
        boolean escopoConfirmado
        ) {

    public enum Regime {
        REGULAR, SIMPLES
    }

    public record Aliquotas(
            @NotNull
            @DecimalMin("0")
            @DecimalMax("100")
            @Digits(integer = 3, fraction = 4)
            BigDecimal cbs,
            @NotNull
            @DecimalMin("0")
            @DecimalMax("100")
            @Digits(integer = 3, fraction = 4)
            BigDecimal ibsEstadual,
            @NotNull
            @DecimalMin("0")
            @DecimalMax("100")
            @Digits(integer = 3, fraction = 4)
            BigDecimal ibsMunicipal) {}

    public record Par(
            @NotBlank
            @Pattern(regexp = "[0-9]{1,3}([.][0-9]{1,34})?")
            String pCBSSN,
            @NotBlank
            @Pattern(regexp = "[0-9]{1,3}([.][0-9]{1,34})?")
            String pIBSSN) {}

    public record LinhaSimples(@Valid
            Par anexoI, @Valid
            Par anexoII, @Valid
            Par anexoIII,
            @Valid
            Par anexoIV, @Valid
            Par anexoV) {}
}
