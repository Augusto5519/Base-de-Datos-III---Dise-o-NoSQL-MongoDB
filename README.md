# Sistema de Gestión de Almacén y Control de Stock — StockFlow NoSQL (`donjuan_db`)

**Materia:** Bases de Datos III — Universidad Champagnat  
**Base de datos:** `donjuan_db`  
**Replica Set:** `labRS` (`localhost:27021`, `localhost:27022`, `localhost:27023`)

---

## 1. Presentación

### Contexto del Negocio y Problemática a Resolver
En la operación diaria de un almacén y comercio minorista/mayorista (*Almacén Don Juan*), la agilidad en la facturación en punto de venta (POS), la trazabilidad del inventario y la inmutabilidad histórica de los comprobantes son requisitos críticos.

Los esquemas relacionales tradicionales suelen fragmentar la información de cada operación en múltiples tablas normalizadas (`ventas`, `detalle_ventas`, `productos`, `clientes`, `medios_pago`). Para emitir o reimprimir un ticket completo, el motor SQL debe ejecutar múltiples `JOIN`, aumentando la latencia de lectura y el costo de I/O. Además, una actualización posterior de precios o descripciones en el catálogo puede alterar registros históricos de facturación si no se implementan mecanismos adicionales de congelamiento de datos.

El sistema resuelve cuatro necesidades centrales:
1. **Baja latencia en punto de venta:** Registrar y consultar comprobantes íntegros en una única operación de lectura/escritura.
2. **Inmutabilidad y auditoría de comprobantes:** Garantizar que aumentos de precios o cambios en los datos del cliente no modifiquen las ventas pasadas.
3. **Catálogo heterogéneo sin columnas nulas:** Soportar productos secos, perecederos con vencimiento/temperatura de conservación y artículos fraccionables por peso en una misma colección.
4. **Continuidad operativa y consistencia:** Soportar caídas de nodos sin detener la operación (*failover*), asegurar consistencia total entre venta y descuento de stock (transacciones ACID) y proteger los datos bajo el principio de mínimo privilegio.

### Justificación del Enfoque NoSQL (MongoDB)
MongoDB como base de datos orientada a documentos resulta adecuada para este dominio porque:
* **Documentos autocontenidos (*Embedding*):** Una venta guarda en un único documento BSON su encabezado, sus ítems con precio congelado y sus medios de pago, evitando uniones en tiempo real.
* **Diseño guiado por consultas (*Query-Driven Design*):** La estructura responde directamente a los patrones de acceso del POS y del área administrativa.
* **Flexibilidad de esquema:** Permite que productos perecederos incluyan lote, vencimiento o temperatura y que los productos secos omitan esos campos sin desperdiciar almacenamiento.
* **Soporte nativo de alta disponibilidad, transacciones ACID y control de acceso:** Permite combinar flexibilidad documental con replica sets, transacciones multidocumento y autenticación basada en roles.

---

## 2. Modelo de datos

El modelo del proyecto (`donjuan_db`) se organiza en cuatro colecciones principales almacenadas en `scripts/data/`: `productos`, `ventas`, `clientes` y `proveedores`. Todas cuentan con 10 documentos iniciales de prueba.

### Esquemas de Colección y Documentos de Ejemplo

#### Colección: `productos` (`scripts/data/seed_productos.json`)
Almacena el catálogo general, precios de costo/venta, stock actual y mínimo, referencia al proveedor y atributos específicos opcionales.

```json
{
  "_id": { "$oid": "66a010f1c3d4e5f6a7b80001" },
  "sku": "ALM-ACE-015",
  "codigo_barras": "7791234567890",
  "nombre": "Aceite de Girasol 1.5L",
  "descripcion": "Aceite vegetal comestible de primera prensada",
  "categoria": "Almacén",
  "subcategoria": "Aceites y Grasas",
  "tags": ["girasol", "comestible", "aceite", "1.5L"],
  "unidad_medida": "UNIDAD",
  "precio_venta": 1850.00,
  "precio_costo": 1320.00,
  "stock": {
    "actual": 145,
    "minimo": 25,
    "ubicacion_estanteria": "Pasillo 3 - Estante B"
  },
  "proveedor_id": { "$oid": "66a010f1c3d4e5f6a7b89999" },
  "atributos_especificos": {
    "lote": "L-2026-08",
    "fecha_vencimiento": { "$date": "2027-04-10T00:00:00Z" }
  },
  "activo": true,
  "fecha_actualizacion": { "$date": "2026-08-15T10:30:00Z" }
}
```

#### Colección: `ventas` (`scripts/data/seed_ventas.json`)
Registra los comprobantes emitidos con copia histórica (*snapshot*) de los datos del cliente y de los ítems vendidos, totales, pagos y logística opcional.

```json
{
  "_id": { "$oid": "66a020f1c3d4e5f6a7b80102" },
  "numero_comprobante": "FC-B-0001-00014520",
  "tipo_comprobante": "FACTURA_B",
  "fecha_emision": { "$date": "2026-08-17T11:20:00Z" },
  "cajero_id": { "$oid": "66a030f1c3d4e5f6a7b80203" },
  "cliente": {
    "cliente_id": { "$oid": "66a040f1c3d4e5f6a7b80304" },
    "nombre_razon_social": "Mariana Gómez",
    "identificacion_fiscal": "27-35890123-4",
    "condicion_iva": "CONSUMIDOR_FINAL"
  },
  "items": [
    {
      "producto_id": { "$oid": "66a010f1c3d4e5f6a7b80001" },
      "sku": "ALM-ACE-015",
      "nombre": "Aceite de Girasol 1.5L",
      "cantidad": 2,
      "precio_unitario": 1850.00,
      "descuento_porcentaje": 0.00,
      "subtotal": 3700.00
    },
    {
      "producto_id": { "$oid": "66a010f1c3d4e5f6a7b80002" },
      "sku": "ALM-ARR-001",
      "nombre": "Arroz Largo Fino 1kg",
      "cantidad": 3,
      "precio_unitario": 950.00,
      "descuento_porcentaje": 5.00,
      "subtotal": 2707.50
    }
  ],
  "totales": {
    "subtotal_bruto": 6550.00,
    "descuento_total": 142.50,
    "recargo": 0.00,
    "total_neto": 6407.50
  },
  "pagos": [
    {
      "metodo": "TRANSFERENCIA",
      "monto": 4000.00,
      "referencia_comprobante": "TRF-9823411"
    },
    {
      "metodo": "EFECTIVO",
      "monto": 2407.50,
      "referencia_comprobante": null
    }
  ],
  "estado": "COMPLETADA"
}
```

#### Colección: `clientes` (`scripts/data/seed_clientes.json`)
Contiene clientes particulares y comerciales, sus vías de contacto, direcciones embebidas y, cuando corresponde, la configuración de cuenta corriente.

```json
{
  "_id": { "$oid": "66a040f1c3d4e5f6a7b80304" },
  "nombre_completo": "Mariana Gómez",
  "tipo_documento": "DNI",
  "documento": "35890123",
  "condicion_iva": "CONSUMIDOR_FINAL",
  "contacto": {
    "email": "mariana.gomez@example.com",
    "telefono": "+54 9 261 4556677"
  },
  "direcciones": [
    {
      "tipo": "ENTREGA",
      "calle": "Av. San Martín",
      "numero": "1420",
      "ciudad": "San Martín",
      "provincia": "Mendoza",
      "codigo_postal": "5570"
    }
  ],
  "cuenta_corriente": {
    "habilitada": true,
    "limite_credito": 50000.00,
    "saldo_actual": 0.00
  },
  "activo": true
}
```

#### Colección: `proveedores` (`scripts/data/seed_proveedores.json`)
Centraliza los datos fiscales y comerciales de cada proveedor y su cronograma de visitas.

```json
{
  "_id": { "$oid": "66a010f1c3d4e5f6a7b89999" },
  "razon_social": "Distribuidora Cuyo S.A.",
  "cuit": "30-71234567-9",
  "condicion_iva": "RESPONSABLE_INSCRIPTO",
  "contacto_comercial": {
    "nombre_representante": "Roberto Fernández",
    "email": "ventas@distribuidoracuyo.com.ar",
    "telefono": "+54 9 261 4889900"
  },
  "rubro_principal": "Alimentos y Bebidas",
  "dias_visita": ["MARTES", "VIERNES"],
  "activo": true
}
```

### Variaciones de Estructura Justificadas por el Negocio
Para aprovechar la flexibilidad documental sin forzar campos `null`, los datasets incluyen variaciones reales del dominio:
1. **`productos`:**
   * `LAC-LECH-001`: incorpora `atributos_especificos` con `lote`, `fecha_vencimiento` y `temperatura_conservacion_celsius`.
   * `PAN-MOL-INT`: incluye `atributos_especificos` con `fecha_elaboracion` y `fecha_vencimiento` (sin temperatura de heladera).
   * `FIA-QSO-TYB`: agrega `venta_al_peso: true`, `unidad_medida: "KG"` y stock decimal (`14.5`). Los productos secos (`ALM-ARR-001`, `LIM-LAV-001`, etc.) omiten `atributos_especificos` y `venta_al_peso`.
2. **`clientes`:**
   * Clientes particulares (`Lucas Rodríguez`, `Ana María Morales`, etc.): omiten el subdocumento `cuenta_corriente`.
   * Clientes comerciales o con crédito (`Rotisería La Abuela S.A.S.`, `Cafetería Central`, `Mariana Gómez`): incorporan `cuenta_corriente` con `limite_credito` y `saldo_actual`.
   * `Rotisería La Abuela S.A.S.` posee **2 direcciones** (`FISCAL` y `SUCURSAL`), mientras que el resto posee 1 dirección.
3. **`ventas`:**
   * `FC-B-0001-00014521`: incorpora el subdocumento `envio_domicilio` (`direccion_destino`, `repartidor`, `estado_envio`, `franja_horaria`) y `recargo_envio` en `totales`, ausentes en las ventas de mostrador.
   * `FC-B-0001-00014520` y `FC-A-0001-00002010`: presentan listas `pagos` de 2 medios combinados, mientras otras ventas tienen 1 solo pago; además `descuento_porcentaje` en `items` solo aparece cuando hay descuento por ítem.
4. **`proveedores`:**
   * Varía la cantidad de elementos en `dias_visita` (de 1 día como `Molinos Río de la Plata` hasta 3 días como `Lácteos La Serenísima Regional`) y la condición fiscal (`RESPONSABLE_INSCRIPTO` vs. `MONOTRIBUTO`).

### Patrones de Acceso por Colección
* **`productos`:** Listar productos activos por categoría para caja/reposición; consultar precios y stock actual por terminal de autoconsulta; actualizar precios y descontar stock por `sku`.
* **`ventas`:** Emitir o reimprimir un comprobante completo por `numero_comprobante` en una sola lectura; auditar ventas de alto valor por rango de fecha; detectar ventas por volumen filtrando elementos de `items`.
* **`clientes`:** Consultar la ficha completa del cliente junto con sus domicilios y verificar qué clientes comerciales tienen `cuenta_corriente.habilitada` y su condición ante el IVA.
* **`proveedores`:** Consultar datos de contacto comercial y días de visita de los proveedores activos al generar órdenes de reposición.

### Fundamentación de Anidar vs. Referenciar

#### Datos Embebidos (*Embedding*)
* **`items` y `pagos` dentro de `ventas` (Patrón *Snapshot*):** Siempre se leen junto con el comprobante al emitir o reimprimir un ticket (patrón de acceso: consulta completa de factura). Embeber `nombre`, `precio_unitario` y `subtotal` garantiza inmutabilidad histórica si el catálogo cambia de precio. Además, la cardinalidad es acotada (1:Few, pocos ítems y 1 a 3 pagos), manteniendo el documento muy por debajo del límite de 16 MB.
* **`direcciones`, `contacto` y `cuenta_corriente` en `clientes`:** Un cliente tiene pocas direcciones (1 a 2) que siempre se consultan junto con su ficha; embeberlas evita múltiples consultas o `$lookup`.
* **`stock` y `atributos_especificos` en `productos`:** Pertenecen exclusivamente a ese producto y se consultan/actualizan de forma atómica junto con él.

#### Datos Referenciados (*Referencing*)
* **`productos.proveedor_id` ➔ `proveedores._id`:** Un proveedor abastece numerosos productos (relación 1:Many). Si se embebieran los datos del proveedor en cada producto, un cambio de teléfono o email obligaría a actualizar múltiples documentos con riesgo de inconsistencia.
* **`ventas.cliente.cliente_id` ➔ `clientes._id`:** Un cliente habitual puede acumular cientos o miles de compras en el tiempo (relación 1:Many no acotada). Embeber las ventas dentro de `clientes` generaría crecimiento ilimitado del documento (*Document Growth*). Se referencia por `cliente_id` y se guarda solo un resumen fiscal liviano en la factura.
* **`ventas.items[].producto_id` ➔ `productos._id`:** Mantiene la trazabilidad exacta hacia el documento maestro del catálogo para reposición, análisis de rotación y transacciones de descuento de stock.

---

## 3. Cambios en el modelo

Entre la Fase 1 (Diseño conceptual) y la Fase 2/3 (Implementación, Replica Set y Transacciones), **el modelo central de 4 colecciones y sus referencias `ObjectId` se mantuvo sin cambios estructurales**. Los ajustes aplicados fueron evoluciones menores orientadas a cubrir casos reales detectados al poblar e implementar:
1. Se incorporaron campos opcionales justificados por el negocio: `venta_al_peso` en `productos` (para artículos fraccionables por kilogramo), `envio_domicilio` y `recargo_envio` en `ventas` con logística, y se hizo opcional `cuenta_corriente` en clientes que operan solo de contado.
2. En el ejemplo de `ventas` de este informe se corrigió el `producto_id` de `ALM-ARR-001` (`66a010f1c3d4e5f6a7b80002`) para mantener consistencia exacta con `scripts/data/seed_productos.json`.
3. Se agregó la colección auxiliar `auditoria` dentro de `donjuan_db` utilizada exclusivamente por `scripts/insercion-continua.js` durante la prueba de *failover* (sin alterar las 4 colecciones del dominio).

---

## 4. Arquitectura

La aplicación (`mongosh` / cliente de punto de venta) se conecta mediante la cadena de conexión completa del **Replica Set `labRS`**, autenticándose con el usuario de aplicación (`appuser`), que posee permisos limitados a `donjuan_db`.

```mermaid
flowchart LR
    App["Aplicación / mongosh\n(usuario: appuser sobre donjuan_db)"] -->|"URI Replica Set\nreplicaSet=labRS"| RS{"Replica Set: labRS"}

    subgraph Cluster ["Clúster Local - Alta Disponibilidad"]
        P[("Nodo 1: Primario\nlocalhost:27021\n(priority: 2)")]
        S[("Nodo 2: Secundario\nlocalhost:27022\n(priority: 1)")]
        A(("Nodo 3: Árbitro\nlocalhost:27023\n(arbiterOnly: true)"))

        P <-->|"Replicación Oplog\n+ Auth keyFile"| S
        P -.-|"Heartbeats / Votos"| A
        S -.-|"Heartbeats / Votos"| A
    end

    RS -->|"Lecturas / Escrituras\ny Transacciones ACID"| P
    RS -.->|"Promoción automática\nen Failover"| S
```

---

## 5. Puesta en marcha

Los siguientes pasos permiten levantar el proyecto **desde cero** en cualquier equipo con **MongoDB Community Server (7.0+)** y **`mongosh`** instalados, usando **rutas relativas** desde la raíz del repositorio (comandos probados en Windows PowerShell).

### 1. Clonar el repositorio y preparar carpetas locales
```powershell
git clone https://github.com/Augusto5519/Base-de-Datos-III---Dise-o-NoSQL-MongoDB.git
cd Base-de-Datos-III---Dise-o-NoSQL-MongoDB

mkdir -Force local\nodo1, local\nodo2, local\arbiter | Out-Null
```

### 2. Generar el archivo `keyFile` local (nunca se sube a Git)
La configuración [config/mongod.conf](config/mongod.conf) habilita `security.authorization: enabled` y `security.keyFile: local/keyfile.key`. Generá el archivo localmente antes de iniciar los nodos:

```powershell
$bytes = New-Object byte[] 756
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[System.IO.File]::WriteAllText((Join-Path (Get-Location) "local\keyfile.key"), [Convert]::ToBase64String($bytes), [System.Text.Encoding]::ASCII)
```
*(En Linux/macOS: `openssl rand -base64 756 > local/keyfile.key && chmod 400 local/keyfile.key`).*

### 3. Levantar los 3 nodos del Replica Set `labRS`
Abrir **tres terminales** ubicadas en la raíz del repositorio (o ejecutarlos en segundo plano) usando [config/mongod.conf](config/mongod.conf):

```powershell
# Terminal 1 - Nodo 1 (Primario)
mongod --config config/mongod.conf --port 27021 --dbpath local/nodo1 --logpath local/nodo1/mongod.log

# Terminal 2 - Nodo 2 (Secundario)
mongod --config config/mongod.conf --port 27022 --dbpath local/nodo2 --logpath local/nodo2/mongod.log

# Terminal 3 - Nodo 3 (Árbitro)
mongod --config config/mongod.conf --port 27023 --dbpath local/arbiter --logpath local/arbiter/mongod.log
```

### 4. Inicializar el Replica Set (`labRS`)
Conectarse al Nodo 1 aprovechando la excepción inicial de `localhost` (antes de crear usuarios) e iniciar el replica set:

```powershell
mongosh "mongodb://localhost:27021/?directConnection=true" --eval "rs.initiate({ _id: 'labRS', members: [ { _id: 0, host: 'localhost:27021', priority: 2 }, { _id: 1, host: 'localhost:27022', priority: 1 }, { _id: 2, host: 'localhost:27023', arbiterOnly: true } ] })"
```

Esperar unos segundos hasta que `localhost:27021` sea elegido `PRIMARY` (se verifica con `rs.status()`).

### 5. Crear el usuario administrador y el usuario de aplicación
*(Reemplazá `<ADMIN_PASS>` y `<APP_PASS>` por contraseñas locales seguras; nunca las subas al repositorio).*

```javascript
// Dentro de mongosh conectado a mongodb://localhost:27021/?directConnection=true
use admin
db.createUser({
  user: "admin",
  pwd: "<ADMIN_PASS>",
  roles: ["root"]
})

// Autenticarse como administrador y crear el usuario de aplicación sobre donjuan_db
db.auth("admin", "<ADMIN_PASS>")
use donjuan_db
db.createUser({
  user: "appuser",
  pwd: "<APP_PASS>",
  roles: [{ role: "readWrite", db: "donjuan_db" }]
})
```

### 6. Sembrar los datos iniciales en el Replica Set
El script [scripts/seed.js](scripts/seed.js) lee los 4 archivos de `scripts/data/` mediante `EJSON.parse()` (conservando `ObjectId` e `ISODate` sin requerir herramientas externas) usando el usuario `appuser`:

```powershell
mongosh "mongodb://appuser:<APP_PASS>@localhost:27021,localhost:27022,localhost:27023/donjuan_db?replicaSet=labRS" -f scripts/seed.js
```

*(Alternativa equivalente si se dispone de `mongoimport` de MongoDB Database Tools: ejecutar `mongoimport --uri "mongodb://appuser:<APP_PASS>@localhost:27021,localhost:27022,localhost:27023/donjuan_db?replicaSet=labRS" --collection <nombre> --file scripts/data/seed_<nombre>.json --jsonArray` para cada colección).*

### 7. Ejecutar consultas, failover y transacción con el usuario de aplicación
```powershell
# 8 consultas CRUD (Sección 6)
mongosh "mongodb://appuser:<APP_PASS>@localhost:27021,localhost:27022,localhost:27023/donjuan_db?replicaSet=labRS" -f scripts/consultas.js

# Prueba de inserción continua para failover (Sección 7)
mongosh "mongodb://appuser:<APP_PASS>@localhost:27021,localhost:27022,localhost:27023/donjuan_db?replicaSet=labRS" -f scripts/insercion-continua.js

# Transacción ACID: escenarios de éxito y fallo (Sección 8)
# (Ejecutar con los 3 nodos activos y luego de re-sembrar si se corrió consultas.js)
mongosh "mongodb://appuser:<APP_PASS>@localhost:27021,localhost:27022,localhost:27023/donjuan_db?replicaSet=labRS" -f scripts/transaccion.js
```

---

## 6. Consultas MQL

Todas las consultas se encuentran comentadas en [scripts/consultas.js](scripts/consultas.js) y se ejecutan sobre `donjuan_db` usando `appuser`.

### Consultas de Lectura (5)

#### Consulta 1: Filtrado básico por coincidencia exacta
* **Problema de negocio:** Permite al personal de caja o reposición listar de forma inmediata todos los productos activos que pertenecen al rubro `"Almacén"`.

```javascript
db.productos.find({
  categoria: "Almacén",
  activo: true
});
```

![Consulta 1 - Filtro exacto](docs/img/consulta1.png)  
*Muestra la ejecución de `find` sobre `productos` filtrando por `categoria: "Almacén"` y `activo: true`; demuestra que devuelve únicamente los 4 artículos activos del rubro Almacén (como `ALM-ACE-015` y `ALM-ARR-001`).*

---

#### Consulta 2: Operadores de comparación (`$gt` sobre importes y fechas)
* **Problema de negocio:** Auditoría contable para identificar compras mayoristas o de alto valor (totales netos superiores a `$10.000`) concretadas a partir del 18 de agosto de 2026.

```javascript
db.ventas.find({
  "totales.total_neto": { $gt: 10000.00 },
  fecha_emision: { $gt: ISODate("2026-08-18T00:00:00Z") }
});
```

![Consulta 2 - Operadores de comparación](docs/img/consulta2.png)  
*Muestra la consulta con `$gt` combinando notación de punto sobre `totales.total_neto` y fecha `ISODate`; demuestra la recuperación precisa de comprobantes de alto monto emitidos desde esa fecha (como `FC-B-0001-00014521`, `FC-A-0001-00002011` y `FC-B-0001-00014526`).*

---

#### Consulta 3: Notación de punto (*Dot Notation*) sobre objetos anidados
* **Problema de negocio:** El área de administración filtra los clientes comerciales que cuentan con una línea de crédito habilitada en su cuenta corriente y figuran como `RESPONSABLE_INSCRIPTO` ante el IVA.

```javascript
db.clientes.find({
  "cuenta_corriente.habilitada": true,
  condicion_iva: "RESPONSABLE_INSCRIPTO"
});
```

![Consulta 3 - Notación de punto](docs/img/consulta3.png)  
*Muestra el filtrado sobre el subdocumento `cuenta_corriente.habilitada`; demuestra cómo consultar campos anidados sin afectar a los documentos de clientes particulares que no tienen `cuenta_corriente`.*

---

#### Consulta 4: Proyección de campos con exclusión explícita del `_id`
* **Problema de negocio:** Terminales de autoconsulta o verificación de precios en góndola. Para minimizar el tráfico de red, se devuelven únicamente SKU, nombre, precio de venta y stock actual, excluyendo el `_id` interno.

```javascript
db.productos.find(
  { activo: true },
  {
    _id: 0,
    sku: 1,
    nombre: 1,
    precio_venta: 1,
    "stock.actual": 1
  }
);
```

![Consulta 4 - Proyección sin _id](docs/img/consulta4.png)  
*Muestra la salida proyectada de `productos`; demuestra que el servidor omite `_id` y los datos sensibles de costo (`precio_costo`), enviando solo la vista liviana requerida por la terminal.*

---

#### Consulta 5: Filtrado en arreglos con operador `$elemMatch`
* **Problema de negocio:** Detección de ventas por volumen o bulto cerrado. Se identifican comprobantes que contengan al menos un mismo ítem con 3 o más unidades y cuyo subtotal supere los `$5.000`.

```javascript
db.ventas.find({
  items: {
    $elemMatch: {
      cantidad: { $gte: 3 },
      subtotal: { $gt: 5000.00 }
    }
  }
});
```

![Consulta 5 - Filtro en arreglos con $elemMatch](docs/img/consulta5.png)  
*Muestra la coincidencia dentro del array `items`; demuestra que `$elemMatch` evalúa ambas condiciones sobre el mismo elemento del arreglo y no entre ítems distintos de la misma factura.*

---

### Operaciones de Escritura (3)

#### Operación 6: Actualización con `$set` (modificación y agregado de propiedad nueva)
* **Problema de negocio:** Actualización comercial del precio de venta del aceite de girasol (`ALM-ACE-015`), refresco de su fecha de modificación e incorporación del nuevo atributo de control bromatológico `requiere_refrigeracion`.

```javascript
db.productos.updateOne(
  { sku: "ALM-ACE-015" },
  {
    $set: {
      precio_venta: 2100.00,
      fecha_actualizacion: new Date(),
      requiere_refrigeracion: false
    }
  }
);
```

![Operación 6 - Actualización con $set](docs/img/consulta6.png)  
*Muestra `matchedCount: 1` y `modifiedCount: 1` sobre `ALM-ACE-015`; demuestra cómo `$set` actualiza campos existentes y añade una nueva propiedad en un único documento sin modificar el esquema del resto de la colección.*

---

#### Operación 7: Decremento atómico con `$inc`
* **Problema de negocio:** Rebaja inmediata y segura de 2 unidades del stock físico tras una venta en mostrador, evitando condiciones de carrera ante operaciones concurrentes.

```javascript
db.productos.updateOne(
  { sku: "ALM-ACE-015" },
  {
    $inc: { "stock.actual": -2 }
  }
);
```

![Operación 7 - Decremento atómico con $inc](docs/img/consulta7.png)  
*Muestra la confirmación atómica (`modifiedCount: 1`) sobre `stock.actual`; demuestra que la resta ocurre en el servidor sin necesidad de leer el valor previo desde el cliente.*

---

#### Operación 8: Eliminación segura con criterio estricto y verificación previa (`deleteOne`)
* **Problema de negocio:** Depuración definitiva del catálogo maestro. Un artículo solo puede eliminarse físicamente tras verificar previamente con `countDocuments`/`find` que está inactivo (`activo: false`), posee stock estrictamente en `0` y coincide su SKU unívoco.

```javascript
const filtroDepuracion = {
  sku: "OBS-GAL-OLD",
  activo: false,
  "stock.actual": 0
};

// Verificación previa obligatoria antes de eliminar
db.productos.countDocuments(filtroDepuracion);
db.productos.find(filtroDepuracion);

// Eliminación segura con criterio estricto
db.productos.deleteOne(filtroDepuracion);
```

![Operación 8 - Verificación previa y eliminación segura](docs/img/consulta8-verificacion.png)  
*Muestra la verificación previa con `countDocuments` y `find` antes de ejecutar `deleteOne` (`deletedCount: 1`) sobre `OBS-GAL-OLD`; demuestra que la baja física se restringe estrictamente al artículo inactivo y sin existencias.*

![Operación 8 - Resultado en Compass](docs/img/consulta8.png)  
*Muestra la confirmación original en MongoDB Compass del borrado seguro del artículo discontinuado `OBS-GAL-OLD`.*

---

## 7. Bitácora del failover

Para validar la alta disponibilidad, se configuró el Replica Set `labRS` con 3 nodos locales:
* **Nodo 1 (`localhost:27021`):** Primario (`priority: 2`)
* **Nodo 2 (`localhost:27022`):** Secundario (`priority: 1`)
* **Nodo 3 (`localhost:27023`):** Árbitro (`arbiterOnly: true`, participa en votaciones sin almacenar datos)

### Script de inserción continua ([scripts/insercion-continua.js](scripts/insercion-continua.js))
El script se conecta con `appuser` usando la cadena completa de `labRS` e inserta un evento en `donjuan_db.auditoria` cada 2 segundos, reportando qué nodo responde como primario:

```javascript
const appDb = db.getSiblingDB("donjuan_db");
let contador = 1;

while (contador <= 100) {
  try {
    const res = appDb.auditoria.insertOne({
      evento: "Ping Failover",
      n: contador,
      fecha: new Date()
    });
    const hello = appDb.runCommand({ hello: 1 });
    print(`[OK] Dato insertado n=${contador} | _id=${res.insertedId} | Primario actual: ${hello.primary}`);
  } catch (e) {
    print(`[FAILOVER] Error de servidor en n=${contador} (Esperando nuevo Primario...): ${e.message}`);
  }
  sleep(2000);
  contador++;
}
```

### Paso a paso observado durante la caída del Primario
1. **Estado inicial:** Con los tres nodos activos, el script inserta de forma continua en el Nodo 1 (`localhost:27021`), replicando por *oplog* hacia `localhost:27022`.

   ![Script de inserción continua](docs/img/failover1.png)  
   *Muestra el bucle de inserción continua en `mongosh` con manejo `try/catch`; demuestra cómo la aplicación tolera desconexiones transitorias sin abortar su ejecución.*

2. **Caída simulada del Primario (`localhost:27021`):** Al detener el proceso `mongod` del Nodo 1 durante la ejecución, el Nodo 2 detecta la pérdida de *heartbeat* (`HostUnreachable` sobre `localhost:27021`) y entra en modo de monitoreo acelerado.

   ![Log de detección de caída en Nodo 2](docs/img/failover2.png)  
   *Muestra el log de `mongod` en el Nodo 2 registrando `Heart beat failed after max retries` y `Host failed in replica set` para `localhost:27021`; demuestra la detección automática del fallo por parte del clúster.*

3. **Elección automática y continuidad del servicio:** Con el Primario caído, quedan activos el Secundario (`27022`) y el Árbitro (`27023`), alcanzando la mayoría necesaria (2 de 3 votos). El Árbitro vota a favor del Nodo 2, que asciende a `PRIMARY`, y `scripts/insercion-continua.js` retoma automáticamente las inserciones sobre `localhost:27022` tras unos segundos de error transitorio (`connect ECONNREFUSED 127.0.0.1:27021`).

   ![Continuidad de inserciones durante el failover](docs/img/failover3-continuidad.png)  
   *Muestra la salida real de `scripts/insercion-continua.js`: inserciones en `localhost:27021` (`n=17..20`), ventana transitoria de error durante la elección (`n=21..24`) y reanudación automática sobre el nuevo primario `localhost:27022` (`n=25..28`); demuestra la tolerancia a fallos y continuidad del servicio.*

---

## 8. Transacción ACID

Para garantizar la consistencia total de un proceso crítico —**registrar una venta y descontar el stock del producto de forma atómica**— se implementó [scripts/transaccion.js](scripts/transaccion.js) utilizando la API de sesiones y transacciones (`session.startTransaction()`).

> **Consideración de arquitectura con Árbitro:** Si el nodo primario estuviera caído en una topología Primario + Secundario + Árbitro, quedaría un único nodo con datos y las confirmaciones con `w: "majority"` expirarían (*waiting for replication timed out*). Por ello, las transacciones deben ejecutarse con los tres nodos operativos.

Todas las operaciones dentro de la transacción utilizan `session.getDatabase("donjuan_db")` (nunca `db` directo) para garantizar que queden incluidas en el ámbito transaccional y puedan revertirse ante un fallo.

### Código comentado ([scripts/transaccion.js](scripts/transaccion.js))

```javascript
// ESCENARIO 1: ÉXITO (commitTransaction)
const session1 = db.getMongo().startSession();
try {
  const txDb = session1.getDatabase("donjuan_db");
  session1.startTransaction();

  const productoTx = txDb.productos.findOne({ sku: "ALM-ACE-015" });
  if (!productoTx || productoTx.stock.actual < 2) {
    throw new Error("Stock insuficiente");
  }

  // Descuento de stock dentro de la transacción
  txDb.productos.updateOne(
    { _id: productoTx._id },
    { $inc: { "stock.actual": -2 }, $set: { fecha_actualizacion: new Date() } }
  );

  // Registro de la venta siguiendo el esquema snapshot del modelo
  txDb.ventas.insertOne({ /* documento de venta real */ });

  session1.commitTransaction();
} catch (err) {
  session1.abortTransaction();
} finally {
  session1.endSession();
}

// ESCENARIO 2: FALLO PROVOCADO POR REGLA DE NEGOCIO (abortTransaction)
const session2 = db.getMongo().startSession();
try {
  const txDb2 = session2.getDatabase("donjuan_db");
  session2.startTransaction();

  const productoTx2 = txDb2.productos.findOne({ sku: "ALM-ARR-001" });
  // Se inserta el comprobante primero dentro de la transacción
  txDb2.ventas.insertOne({ /* intento de venta por 500 unidades */ });

  // Falla la regla de negocio (stock disponible 90 < 500 solicitadas)
  if (productoTx2.stock.actual < 500) {
    throw new Error("Regla de negocio violada: stock insuficiente");
  }

  session2.commitTransaction();
} catch (err) {
  // Revierte la inserción previa: la base queda intacta
  session2.abortTransaction();
} finally {
  session2.endSession();
}
```

### Evidencia de los Escenarios de Éxito y Fallo
Al ejecutar `scripts/transaccion.js` sobre el replica set `labRS` con `appuser`, el script imprime el estado **antes y después** de cada escenario:
* **Éxito (`commitTransaction`):** El stock de `ALM-ACE-015` se reduce atómicamente en 2 unidades y el nuevo comprobante queda persistido en `ventas`.
* **Fallo provocado (`abortTransaction`):** Aunque el `insertOne` en `ventas` se ejecuta antes de la validación, al lanzarse la excepción por stock insuficiente (`90 < 500`), `abortTransaction()` revierte la operación: el stock de `ALM-ARR-001` permanece intacto, el conteo total de `ventas` no varía y el comprobante fallido devuelve `null`.

![Evidencia de transacciones ACID antes y después (Commit y Rollback)](docs/img/transaccion-antes-despues.png)  
*Muestra el estado antes y después de ambos escenarios ejecutados con `scripts/transaccion.js` sobre `labRS`: en el Commit el stock de `ALM-ACE-015` pasa de `145` a `143` y se guarda el comprobante; en el Rollback, ante stock insuficiente (`90 < 500`), `abortTransaction()` revierte la venta previa y deja la base intacta.*

![Evidencia inicial de transacciones ACID](docs/img/transaccion.png)  
*Muestra la prueba inicial en `mongosh` confirmando la ejecución de `commitTransaction()` y `abortTransaction()` sobre el Replica Set `labRS`.*

---

## 9. Reporte de seguridad

### Configuración Aplicada (*Security by Design*)
En [config/mongod.conf](config/mongod.conf) se habilitaron dos controles obligatorios en todos los nodos del clúster:
1. **Autorización obligatoria (`security.authorization: enabled`):** Exige credenciales válidas para cualquier lectura, escritura o comando administrativo.
2. **Autenticación interna entre nodos (`security.keyFile`):** Archivo de clave secreta compartida localmente (`local/keyfile.key`, excluido del repositorio mediante `.gitignore`) que impide que un nodo no autorizado se una al replica set `labRS` o replique su *oplog*.

### Principio de Mínimo Privilegio (Roles Creados)
Se separaron las responsabilidades en dos cuentas:
* **`admin` (en base `admin`, rol `root`):** Reservado exclusivamente para tareas de administración del clúster (`rs.status()`, creación de usuarios y mantenimiento).
* **`appuser` (en base `donjuan_db`, rol `{ role: "readWrite", db: "donjuan_db" }`):** Utilizado por la aplicación y por todos los scripts de operación (`seed.js`, `consultas.js`, `insercion-continua.js`, `transaccion.js`). No puede leer ni modificar la base `admin`, `local` ni crear usuarios.

### Prueba de Acceso Anónimo Rechazado

![Bloqueo de acceso anónimo Unauthorized](docs/img/seguridad.png)  
*Muestra el intento de ejecutar `db.auditoria.find()` en `donjuan_db` sin autenticación, recibiendo `MongoServerError[Unauthorized]: Command find requires authentication`; demuestra que la base rechaza cualquier acceso anónimo.*

Asimismo, al intentar consultar colecciones administrativas con `appuser` (por ejemplo `db.getSiblingDB("admin").system.users.findOne()`), MongoDB rechaza la operación con `not authorized on admin`, comprobando el aislamiento por mínimo privilegio:

![Verificación de mínimo privilegio con appuser](docs/img/seguridad-appuser.png)  
*Muestra a `appuser` autenticado operando sobre `donjuan_db` (`countDocuments() -> 10`) y siendo rechazado al intentar leer `admin.system.users`; demuestra el cumplimiento del principio de mínimo privilegio.*

### Mitigación de Ataques a Servidores Expuestos
Durante los últimos años, miles de instancias MongoDB expuestas sin autenticación fueron víctimas de ataques automatizados (secuestro/ransomware con borrado de colecciones y notas de rescate, exfiltración de datos de clientes y alteración de registros). Esta configuración neutraliza esos vectores porque:
* **Bloquea conexiones anónimas:** Ningún cliente externo puede listar bases ni ejecutar comandos sin autenticarse.
* **Limita el radio de impacto:** Aun si las credenciales de `appuser` se vieran comprometidas, el atacante no posee privilegios de administración del servidor ni acceso a otras bases de datos.
* **Protege la replicación interna:** Con `bindIp: 127.0.0.1` y `keyFile`, ningún atacante puede conectar un nodo secundario falso para copiar el *oplog*.

---

## 10. Conclusiones

### Aprendizajes Clave
* **Modelado orientado a patrones de acceso:** Diseñar los documentos a partir de cómo consulta la aplicación evita `JOIN` costosos en punto de venta (mediante el patrón *snapshot* en `ventas`) y previene el crecimiento ilimitado de documentos (*Document Growth*) al referenciar relaciones 1:Many no acotadas.
* **Flexibilidad controlada:** La ausencia de esquema rígido permite convivir en una misma colección a productos secos, perecederos y fraccionables sin columnas nulas, manteniendo identificadores y estructura base consistentes.
* **Alta disponibilidad y consistencia:** Configurar un Replica Set con árbitro garantiza continuidad ante fallos de nodo sin intervención manual, mientras que las transacciones ACID multidocumento aseguran que operaciones críticas (venta + descuento de stock) se apliquen de forma indivisible.
* **Seguridad desde el despliegue:** Activar `authorization`, `keyFile` y separar el usuario administrador del usuario de aplicación (`appuser`) transforma una base vulnerable por defecto en una arquitectura lista para producción.

### Mejoras Posibles para una Próxima Versión
1. **Índices específicos y TTL:** Crear índices únicos sobre `productos.sku`, `productos.codigo_barras` y `ventas.numero_comprobante`, además de un índice compuesto por categoría/estado y un índice TTL sobre `auditoria`.
2. **Validación de esquema (`$jsonSchema`):** Incorporar reglas de validación en el motor de MongoDB para exigir tipos mínimos obligatorios (por ejemplo, precios y stocks no negativos) sin perder flexibilidad en campos opcionales.
3. **Cifrado en tránsito (TLS/SSL):** Reemplazar las conexiones locales en texto plano por certificados TLS entre clientes y nodos del replica set.
4. **Contenerización y backups:** Empaquetar los tres nodos en `docker-compose` para despliegues portables y automatizar respaldos periódicos con `mongodump --oplog`.
