# Nexo en Supabase · Handoff para Claude Code y Fable

Este paquete permite leer los datos, modificarlos y refactorizar tablas y vistas de la base compartida. Está conectado al proyecto activo. El acceso funciona desde PostgreSQL sin iniciar sesión en el panel de Supabase.

## Primer uso

Copia esta carpeta fuera del repositorio y guarda en ella el archivo privado `credenciales.env` que entrega el administrador por un canal seguro. Si recibiste el ZIP cifrado, ya incluye ese archivo. Abre una terminal en la carpeta que contiene `nexo.py`. Necesitas Python 3.10 o posterior. En macOS y Linux puedes usar estos comandos.

```bash
chmod 600 credenciales.env
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python nexo.py fetch
python nexo.py ensayar ensayo.sql
```

En Windows con PowerShell puedes ejecutar lo mismo sin activar el entorno.

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe nexo.py fetch
.\.venv\Scripts\python.exe nexo.py ensayar ensayo.sql
```

La primera consulta devuelve cinco paquetes, desde IWP-032 hasta IWP-073. El ensayo usa una transacción para añadir una columna, actualizar una fila y crear una tabla de prueba. Debe terminar con `ROLLBACK completado`. Probamos ambas operaciones contra el proyecto el 20 de diciembre de 2026.

## Conexión y credenciales

Abre **credenciales.env** localmente para ver la contraseña explícita en `PGPASSWORD` y la cadena completa en `DATABASE_URL`. El script las lee automáticamente. La URL usa una ruta relativa al certificado. Si usas un cliente con otro directorio de trabajo, selecciona el certificado por su ruta absoluta.

| Campo | Valor |
|---|---|
| Proyecto | [nexo-piloto-logistica](https://supabase.com/dashboard/project/behhxgbmfjkxityyexvu) |
| Organización | albfr's Org |
| Región | São Paulo, sa-east-1 |
| Servidor IPv4 · Session pooler | aws-0-sa-east-1.pooler.supabase.com |
| Puerto | 5432 |
| Base | postgres |
| Usuario completo de conexión | nexo_fable.behhxgbmfjkxityyexvu |
| Rol dentro de PostgreSQL | nexo_fable |
| Rol para migraciones | nexo_owner |
| Esquema | nexo |
| TLS | verify-full con prod-ca-2021.crt incluido |

Para DBeaver, DataGrip o pgAdmin elige el controlador PostgreSQL, copia los valores de la tabla y toma la contraseña del archivo privado. En la sección SSL selecciona el certificado raíz y verifica el nombre del servidor. El sufijo del usuario identifica al proyecto ante el pooler. La cuenta admite cinco conexiones simultáneas.

La cuenta tiene permisos de propietario sobre los objetos de `nexo`. Puede modificar datos, eliminar tablas y cambiar su estructura. La cuenta no administra el proyecto, no incluye tokens de Supabase y no requiere una clave de servicio. El esquema es privado. Para acceder desde una aplicación usa PostgreSQL en el servidor y una cuenta de aplicación con permisos mínimos. Mantén estas credenciales fuera del navegador, del repositorio, de los registros y de los mensajes a modelos.

## Contexto de los datos

La fuente fue la versión 9 de Nexo en SQLite, Edificio Horizonte, Torre A. Es una instantánea independiente de la demo local y del escenario Parque Alerce. La OC-4812 registra 100 placas solicitadas, 75 aceptadas y reservadas y 25 pendientes.

| Objeto | Contenido |
|---|---|
| nexo.organizaciones | Seis empresas y una oficina técnica dependiente de Constructora |
| nexo.ordenes_compra | Orden, obra, material, comprador y proveedor |
| nexo.state | Fila id 1 con version, data y undo. Los dos últimos campos son JSONB |
| nexo.drafts | Cuatro borradores con orden de inserción. El remitente se calcula desde data |
| nexo.paquetes, nexo.recepciones, nexo.solicitudes, nexo.actividad | Vistas sobre state.data con cinco paquetes, una recepción, cuatro solicitudes y nueve eventos |

Para modificar un paquete revisa primero `state.data->'jobs'`. Conserva la relación entre reservas, recepciones y faltantes. Al editar el estado compartido, conserva la copia anterior en `undo`, comprueba la versión leída en el WHERE, incrementa `version` y verifica que se haya actualizado una fila. El servidor original aún escribe en SQLite.

## Cambios y respaldo

Las tres migraciones de [supabase/migrations](../migrations/) ya están aplicadas. Son material de referencia. El [archivo de verificación](../verificar_nexo.sql) compara la instantánea inicial y puede dejar de ser válido después de un refactor.

| Comando | Efecto |
|---|---|
| `python nexo.py consultar consulta.sql` | Ejecuta una consulta en modo de solo lectura |
| `python nexo.py consultar supabase/verificar_nexo.sql` | Comprueba la carga original |
| `python nexo.py psql` | Abre una consola interactiva si tienes psql instalado |
| `python nexo.py respaldo` | Usa pg_dump 17 o superior para guardar el esquema nexo y sus datos en un archivo .dump |
| `python nexo.py ensayar cambio.sql` | Ejecuta el cambio y revierte la transacción |
| `python nexo.py aplicar cambio.sql` | Confirma el cambio en la base compartida |

Para probar el refactor en una base local vacía, usa `pg_restore --no-owner --no-acl --exit-on-error --dbname=nexo_local archivo.dump`. Verifica que el destino sea una base local nueva y que su esquema nexo aún no exista.

Antes de aplicar cambios conserva un respaldo actualizado. Para inspeccionar el archivo usa `pg_restore --list archivo.dump`. El respaldo se limita al esquema de la demo. El equipo debe conservar también los archivos de migración y las instrucciones de permisos.

Crea un archivo SQL nuevo para cada cambio y otro para su reversión. Usa nombres con esquema explícito. El script establece `SET LOCAL ROLE nexo_owner` al migrar. Si trabajas con otro cliente, inicia una transacción y ejecuta esa sentencia antes del cambio. Mantén RLS en las tablas nuevas y usa vistas con `security_invoker = true`.

El script controla la transacción. Usa solo SQL revisado, sin BEGIN, COMMIT, ROLLBACK, comandos propios de psql ni operaciones que requieran ejecutarse fuera de una transacción. Un COMMIT dentro del archivo rompería la garantía del ensayo. El avance de secuencias y los efectos externos pueden sobrevivir al rollback. Ensaya cambios destructivos sobre una copia aislada.

La ejecución por PostgreSQL directo no actualiza el historial de Supabase CLI. Elige una sola vía de aplicación. Si el proyecto usa la CLI para una migración, entrega el SQL al administrador para desplegarlo mediante ese flujo y evita aplicarlo por duplicado. Para aplicar directamente, guarda el SQL revisado y registra fecha y resultado en el equipo.

## Instrucción para Claude Code o Fable

> Lee HANDOFF.md y los SQL de referencia. Usa nexo.py sin mostrar credenciales.env, variables de entorno ni la URL privada. Ejecuta fetch y consulta el esquema antes de cambiarlo. Diseña el refactor en un archivo nuevo, conserva los datos y prepara una reversión. Haz un respaldo y ensaya la migración. Muéstrame el resultado y el impacto antes de confirmar el cambio en la base compartida. No vuelvas a ejecutar las tres migraciones iniciales.

## Control del acceso

Entrega el ZIP y su clave por canales separados. Quienes utilicen esta cuenta compartirán permisos e identidad en el registro de actividad. Para suspender nuevas conexiones, el administrador puede ejecutar `ALTER ROLE nexo_fable NOLOGIN` desde el editor SQL de Supabase. Cierra además las sesiones activas. Al terminar el trabajo, rota la clave o suspende la cuenta.
