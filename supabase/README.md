# Nexo en Supabase

La fuente es la copia de `/data/nexo.sqlite` del volumen Docker `hack-cchc-2026_nexo-data`. El estado de Edificio Horizonte, Torre A, corresponde a la versión 9. La demo de Nexo identifica la OC-4812 en su interfaz. La obra, las partes, el material y las 100 unidades de esa orden provienen de esa interfaz. El escenario Parque Alerce de la rama dev es independiente.

## Proyecto activo

[Panel de nexo-piloto-logistica](https://supabase.com/dashboard/project/behhxgbmfjkxityyexvu) · [Tablas](https://supabase.com/dashboard/project/behhxgbmfjkxityyexvu/editor) · [Editor SQL](https://supabase.com/dashboard/project/behhxgbmfjkxityyexvu/sql)

El proyecto está en São Paulo (`sa-east-1`). En el editor de tablas, seleccionar el esquema `nexo`. Las migraciones `20261220064114_nexo` y `20261220064120_datos_nexo` ya se aplicaron a este proyecto. Se verificó la igualdad de los campos JSON del estado, la copia para deshacer y los cuatro borradores ordenados con la fuente SQLite.

## Acceso de migración

La [guía para el equipo](handoff/HANDOFF.md) incluye comandos de consulta, respaldo y migración. Las credenciales se entregan por separado.

La tercera migración, `20261220070027_acceso_nexo_fable`, se aplicó al proyecto. Crea el grupo propietario `nexo_owner` y la cuenta PostgreSQL `nexo_fable`, con un límite de cinco conexiones. La contraseña se configura fuera del historial. El esquema sigue bajo control de `postgres`. Para que los nuevos objetos tengan el mismo propietario, ejecutar `SET LOCAL ROLE nexo_owner` dentro de la transacción de cada cambio y calificar los objetos con `nexo.`.

El acceso se puede suspender como administrador con `ALTER ROLE nexo_fable NOLOGIN`. Esto impide conexiones nuevas. Las sesiones abiertas se deben cerrar por separado. Mantener las credenciales y los respaldos fuera del repositorio.

## Carga en un proyecto vacío

Las tres migraciones se aplican en orden. La primera crea el esquema privado `nexo`, las empresas, la oficina técnica y la orden de compra. La segunda inserta el estado y los borradores. La tercera configura roles y requiere privilegios de administración. Para un proyecto ya vinculado con Supabase CLI, usar `supabase db push` y después ejecutar [la verificación](verificar_nexo.sql) con el propietario de la base.

Para una carga manual desde el editor SQL de un proyecto vacío se puede generar un único archivo desde la raíz del repositorio. Es una alternativa a la CLI. El editor no registra las versiones en el historial de la CLI.

```sh
mkdir -p tmp
{
  echo 'begin;'
  cat supabase/migrations/20261220064114_nexo.sql
  cat supabase/migrations/20261220064120_datos_nexo.sql
  cat supabase/migrations/20261220070027_acceso_nexo_fable.sql
  cat supabase/verificar_nexo.sql
  echo 'commit;'
} > tmp/nexo_supabase.sql
```

La verificación exige cinco paquetes, cuatro solicitudes abiertas, nueve eventos, una recepción y cuatro borradores. Se aceptaron 75 placas de 100 y faltan 25. Una segunda carga se detiene sin sobrescribir el estado.

## Consultas

```sql
select * from nexo.organizaciones order by tipo, nombre;
select codigo, piso, empresa, reservadas, faltan from nexo.paquetes order by piso;
select * from nexo.recepciones;
select * from nexo.solicitudes where not cerrada;
select * from nexo.actividad order by posicion;
```

Las cuatro vistas consultan el JSONB de `nexo.state`. La columna `undo` conserva la corrección disponible y `nexo.drafts.posicion` guarda el orden de los borradores de SQLite. Las seis empresas y el área de oficina técnica son registros de la demo. La organización que administra el proyecto en Supabase es independiente.

El esquema no concede permisos a `anon` ni a `authenticated`. Las tablas tienen RLS habilitado. La demo original mantiene su almacenamiento SQLite y esta copia no se sincroniza automáticamente.

## Reproducir la exportación

Con la copia local de la base y Python 3, este comando comprueba la integridad y compara la exportación sin modificar la migración original. Revisar cualquier cambio en los mensajes simulados antes de compartir otra instantánea.

```sh
python3 scripts/exportar_nexo.py tmp/nexo/nexo.sqlite > tmp/datos_nexo.sql
cmp tmp/datos_nexo.sql supabase/migrations/20261220064120_datos_nexo.sql
```

La [cadena de valor ficticia del Edificio Mirador Los Aromos](cadena/README.md) agrega objetos `cad_` al esquema. Está aplicada desde el 20-dic-2026 y sus escenarios se ensayan por separado.
