package com.finvista.integration.contaazul;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import java.nio.file.*;
import java.sql.*;
import static org.junit.jupiter.api.Assertions.*;
class RevenueCenterPostgresIT {
    @Test void migracaoIdempotenteNaoConfiguraOutrasEmpresasNemSobrescreveAdministrador() throws Exception {
        try(var pg=new PostgreSQLContainer<>("postgres:18-alpine").withEnv("PGDATA","/var/lib/postgresql/data")) {
            pg.start();
            try(var c=DriverManager.getConnection(pg.getJdbcUrl(),pg.getUsername(),pg.getPassword());var s=c.createStatement()) {
                s.execute("create table clientes(id bigint primary key,nome varchar(150))");
                s.execute("insert into clientes values (2,'INTITUTO RICKER'),(7,'LR Clinic Ltda'),(3,'Potencial Icker')");
                var sql=Files.readString(Path.of("sql","MIGRACAO-CENTROS-RECEITA-POR-EMPRESA.sql"));
                s.execute(sql);s.execute(sql);
                try(var r=s.executeQuery("select count(*) from receita_centros_config")){assertTrue(r.next());assertEquals(2,r.getInt(1));}
                s.execute("update receita_centros_config set centros_json='[\"Consultoria\"]',versao=1 where cliente_id=7");
                s.execute(sql);
                try(var r=s.executeQuery("select centros_json,versao from receita_centros_config where cliente_id=7")) {
                    assertTrue(r.next());assertEquals("[\"Consultoria\"]",r.getString(1));assertEquals(1,r.getInt(2));
                }
            }
        }
    }
}
