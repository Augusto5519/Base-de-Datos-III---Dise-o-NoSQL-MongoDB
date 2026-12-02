// BASE DE DATOS III - PROYECTO DON JUAN (StockFlow NoSQL)
// ARCHIVO: scripts/consultas.js
// Base de Datos: donjuan_db
//
// Ejecución con usuario de aplicación contra el Replica Set:
//   mongosh "mongodb://appuser:<PASS>@localhost:27021,localhost:27022,localhost:27023/donjuan_db?replicaSet=labRS" -f scripts/consultas.js

const appDb = db.getSiblingDB("donjuan_db");

// ============================================================================
// CONSULTAS DE LECTURA CRÍTICAS (READ - 5)
// ============================================================================

// 1. FILTRADO BÁSICO POR COINCIDENCIA EXACTA
// Caso de negocio: El cajero o repositor filtra el catálogo para listar únicamente
// los productos activos que pertenecen a la categoría "Almacén".
print("\n=== 1. Productos activos de categoría Almacén ===");
printjson(
  appDb.productos.find({
    categoria: "Almacén",
    activo: true
  }).toArray()
);

// 2. OPERADORES DE COMPARACIÓN ($gt, $lt, $in) SOBRE CAMPOS NUMÉRICOS O FECHAS
// Caso de negocio: Auditoría de compras mayoristas/alto valor. Se buscan ventas cuyo
// total neto sea mayor a $10.000 y cuya fecha de emisión sea posterior al 18 de Agosto de 2026.
print("\n=== 2. Ventas > $10.000 posteriores al 18/08/2026 ===");
printjson(
  appDb.ventas.find({
    "totales.total_neto": { $gt: 10000.00 },
    fecha_emision: { $gt: ISODate("2026-08-18T00:00:00Z") }
  }).toArray()
);

// 3. ACCESO A PROPIEDADES EN OBJETOS ANIDADOS (DOT NOTATION)
// Caso de negocio: El sector de administración necesita listar los clientes que tienen
// una cuenta corriente habilitada y cuya condición fiscal es "RESPONSABLE_INSCRIPTO".
print("\n=== 3. Clientes Responsables Inscriptos con cuenta corriente habilitada ===");
printjson(
  appDb.clientes.find({
    "cuenta_corriente.habilitada": true,
    condicion_iva: "RESPONSABLE_INSCRIPTO"
  }).toArray()
);

// 4. PROYECCIÓN DE CAMPOS ESPECÍFICA CON EXCLUSIÓN EXPLÍCITA DEL _id
// Caso de negocio: Terminal de autoconsulta o verificación de precios de clientes.
// Para optimizar el tráfico de red, solo se proyectan SKU, nombre, precio de venta y stock actual,
// ocultando el identificador interno _id.
print("\n=== 4. Catálogo proyectado sin _id ===");
printjson(
  appDb.productos.find(
    { activo: true },
    {
      _id: 0,
      sku: 1,
      nombre: 1,
      precio_venta: 1,
      "stock.actual": 1
    }
  ).toArray()
);

// 5. FILTRADO EN ARREGLOS UTILIZANDO OPERADORES ESPECÍFICOS ($elemMatch)
// Caso de negocio: Detección de ventas por bulto/volumen. Se buscan comprobantes que contengan
// al menos un ítem donde la cantidad comprada sea mayor o igual a 3 y el subtotal de ese ítem supere los $5.000.
print("\n=== 5. Ventas con ítems por volumen (cantidad >= 3 y subtotal > $5.000) ===");
printjson(
  appDb.ventas.find({
    items: {
      $elemMatch: {
        cantidad: { $gte: 3 },
        subtotal: { $gt: 5000.00 }
      }
    }
  }).toArray()
);

// ============================================================================
// OPERACIONES DE ESCRITURA (UPDATE & DELETE - 3)
// ============================================================================

// 6. ACTUALIZACIÓN CON OPERADOR $set (MODIFICA Y AGREGA PROPIEDAD NUEVA)
// Caso de negocio: Actualización de precio de venta sobre el aceite de girasol e incorporación
// del nuevo atributo de control bromatológico 'requiere_refrigeracion'.
print("\n=== 6. Actualización con $set (precio_venta + requiere_refrigeracion) ===");
printjson(
  appDb.productos.updateOne(
    { sku: "ALM-ACE-015" },
    {
      $set: {
        precio_venta: 2100.00,
        fecha_actualizacion: new Date(),
        requiere_refrigeracion: false
      }
    }
  )
);

// 7. ACTUALIZACIÓN ATÓMICA CON OPERADOR $inc (INCREMENTO/DECREMENTO)
// Caso de negocio: Descuento atómico de existencias tras concretar una venta.
// Se reduce el stock físico del aceite en 2 unidades de forma segura contra concurrencia.
print("\n=== 7. Decremento atómico de stock con $inc ===");
printjson(
  appDb.productos.updateOne(
    { sku: "ALM-ACE-015" },
    {
      $inc: { "stock.actual": -2 }
    }
  )
);

// 8. OPERACIÓN DE ELIMINACIÓN SEGURA (deleteOne CON FILTRO ESTRICTO Y VERIFICACIÓN PREVIA)
// Caso de negocio: Depuración de catálogo. Solo se permite dar de baja definitiva un producto
// si está inactivo (activo: false), su stock físico es estrictamente 0 y coincide su SKU exacto.
print("\n=== 8. Verificación previa y eliminación segura (deleteOne) ===");
const filtroDepuracion = {
  sku: "OBS-GAL-OLD",
  activo: false,
  "stock.actual": 0
};
const encontrados = appDb.productos.countDocuments(filtroDepuracion);
print(`Documentos que cumplen el criterio estricto de baja: ${encontrados}`);
printjson(appDb.productos.find(filtroDepuracion, { _id: 0, sku: 1, nombre: 1, activo: 1, "stock.actual": 1 }).toArray());

if (encontrados === 1) {
  printjson(appDb.productos.deleteOne(filtroDepuracion));
} else {
  print("No se ejecutó deleteOne: no existe exactamente 1 documento que cumpla las condiciones seguras.");
}
