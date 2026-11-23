package com.finvista.service;

public final class RevenueIndicatorPolicy {
    private RevenueIndicatorPolicy() {}

    public static boolean incluir(String tipo, String centro) {
        return !"RECEITA".equalsIgnoreCase(tipo == null ? "" : tipo.trim())
                || (centro != null && "Receita".equalsIgnoreCase(centro.strip()));
    }
}
