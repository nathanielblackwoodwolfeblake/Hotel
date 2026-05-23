const express = require("express");
const reporteController = require("../controllers/reporte.controller");
const { verificarToken } = require("../middlewares/auth.middleware");

const router = express.Router();

// Todas las rutas requieren autenticación
router.use(verificarToken);

// Reportes principales
router.get("/clientes-frecuentes", reporteController.getClientesFrecuentes);
router.get("/habitaciones-mas-usadas", reporteController.getHabitacionesMasUsadas);
router.get("/servicios-mas-vendidos", reporteController.getServiciosMasVendidos);
router.get("/ocupacion-sucursal", reporteController.getOcupacionPorSucursal);
router.get("/ingresos-mensuales", reporteController.getIngresosMensuales);

// Reportes adicionales
router.get("/ingresos/rango", reporteController.getIngresosPorRango);
router.get("/dashboard-completo", reporteController.getDashboardCompleto);
router.get("/resumen-ejecutivo", reporteController.getResumenEjecutivo);

module.exports = router;