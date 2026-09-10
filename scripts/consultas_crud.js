// BASE DE DATOS III - PROYECTO DON JUAN (FASE 2)
// ARCHIVO: consultas_crud.js
// Base de Datos: donjuan_db


// Seleccionamos la base de datos de trabajo
use('donjuan_db');


// CONSULTAS DE LECTURA CRÍTICAS (READ)

// 1. FILTRADO BÁSICO POR COINCIDENCIA EXACTA
// Caso de negocio: El cajero o repositor filtra el catálogo para listar únicamente
// los productos activos que pertenecen a la categoría "Almacén".
db.productos.find({
categoria: "Almacén",
activo: true
});

// 2. OPERADORES DE COMPARACIÓN ($gt, $lt, $in) SOBRE CAMPOS NUMÉRICOS O FECHAS
// Caso de negocio: Auditoría de compras mayoristas/alto valor. Se buscan ventas cuyo 
// total neto sea mayor a $10.000 y cuya fecha de emisión sea posterior al 18 de Agosto de 2026.
db.ventas.find({
"totales.total_neto": { $gt: 10000.00 },
fecha_emision: { $gt: ISODate("2026-08-18T00:00:00Z") }
});

// 3. ACCESO A PROPIEDADES EN OBJETOS ANIDADOS (DOT NOTATION)
// Caso de negocio: El sector de administración necesita listar los clientes que tienen 
// una cuenta corriente habilitada y cuya condición fiscal es "RESPONSABLE_INSCRIPTO".
db.clientes.find({
"cuenta_corriente.habilitada": true,
condicion_iva: "RESPONSABLE_INSCRIPTO"
});

// 4. PROYECCIÓN DE CAMPOS ESPECÍFICA CON EXCLUSIÓN EXPLÍCITA DEL _id
// Caso de negocio: Terminal de autoconsulta o verificación de precios de clientes.
// Para optimizar el tráfico de red, solo se proyectan SKU, nombre, precio de venta y stock actual,
// ocultando el identificador interno _id.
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

// 5. FILTRADO EN ARREGLOS UTILIZANDO OPERADORES ESPECÍFICOS ($elemMatch)
// Caso de negocio: Detección de ventas por bulto/volumen. Se buscan comprobantes que contengan 
// al menos un ítem donde la cantidad comprada sea mayor o igual a 3 y el subtotal de ese ítem supere los $5.000.
db.ventas.find({
items: {
    $elemMatch: {
    cantidad: { $gte: 3 },
    subtotal: { $gt: 5000.00 }
    }
}
});


// ACTUALIZACIONES ATÓMICAS (UPDATE & DELETE)


// 6. ACTUALIZACIÓN CON OPERADOR $set (MODIFICA Y AGREGA PROPIEDAD NUEVA)
// Caso de negocio: Actualización de precio de venta sobre el aceite de girasol e incorporación
// del nuevo atributo de control bromatológico 'requiere_refrigeracion'.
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

// 7. ACTUALIZACIÓN ATÓMICA CON OPERADOR $inc (INCREMENTO/DECREMENTO)
// Caso de negocio: Descuento atómico de existencias tras concretar una venta.
// Se reduce el stock físico del aceite en 2 unidades de forma segura contra concurrencia.
db.productos.updateOne(
{ sku: "ALM-ACE-015" },
{
    $inc: { "stock.actual": -2 }
}
);

// 8. OPERACIÓN DE ELIMINACIÓN SEGURA (deleteOne CON FILTRO ESTRICTO)
// Caso de negocio: Depuración de catálogo. Solo se permite dar de baja definitiva un producto
// si está inactivo (activo: false), su stock físico es estrictamente 0 y coincide su SKU exacto.
db.productos.deleteOne({
sku: "OBS-GAL-OLD",
activo: false,
"stock.actual": 0
});