package com.finvista.service;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;
public final class RevenueIndicatorPolicy {
    private RevenueIndicatorPolicy() {}
    private static final Pattern NAO_OPERACIONAL = Pattern.compile(
            "\\b(emprestimos?|financiamentos?|aplicacoes|aplicacao|resgates?)\\b");
    public static String chave(String nome) {
        return nome == null ? "" : Normalizer.normalize(nome,Normalizer.Form.NFKC).strip()
                .replaceAll("(?U)\\s+"," ").toLowerCase(Locale.ROOT);
    }
    public static boolean permitido(String centro) {
        String key=Normalizer.normalize(chave(centro),Normalizer.Form.NFD).replaceAll("\\p{M}","");
        return !Set.of("","sem centro","sem centro de custo","centro a revisar").contains(key)
                && !NAO_OPERACIONAL.matcher(key).find();
    }
    public static boolean incluir(String tipo,String centro,RevenueCenterService.Resumo regra) {
        if("AUTOMATICO".equals(regra.modo()))
            return !"RECEITA".equalsIgnoreCase(tipo==null?"":tipo.trim()) || permitido(centro);
        return incluir(tipo,centro,regra.centros());
    }
    public static boolean incluir(String tipo,String centro,List<String> centros) {
        return !"RECEITA".equalsIgnoreCase(tipo==null?"":tipo.trim())
                || (permitido(centro) && centros!=null && centros.stream().anyMatch(c->chave(c).equals(chave(centro))));
    }

    public static boolean incluir(String tipo,String centro) {
        return incluir(tipo,centro,List.of("Receita"));
    }
}
