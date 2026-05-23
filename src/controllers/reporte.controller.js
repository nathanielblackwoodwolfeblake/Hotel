const pool = require("../config/db");

/* =========================
   CLIENTES FRECUENTES
   Usa: sp_reporte_clientes_frecuentes()
========================= */
exports.getClientesFrecuentes = async (req, res) => {
  try {
    const [rows] = await pool.query("CALL sp_reporte_clientes_frecuentes()");
    
    const reporte = (rows[0] || []).map(r => ({
      docId: r.docId,
      cliente: r.cliente,
      totalReservas: r.total_reservas,
      totalHospedaje: parseFloat(r.total_hospedaje) || 0
    }));
    
    res.json({
      success: true,
      data: reporte
    });
  } catch (error) {
    console.error("Error en getClientesFrecuentes:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   HABITACIONES MÁS USADAS
   Usa: sp_reporte_habitaciones_mas_usadas()
========================= */
exports.getHabitacionesMasUsadas = async (req, res) => {
  try {
    const [rows] = await pool.query("CALL sp_reporte_habitaciones_mas_usadas()");
    
    const reporte = (rows[0] || []).map(r => ({
      id: r.id,
      tipo: r.tipo,
      vecesReservada: r.veces_reservada
    }));
    
    res.json({
      success: true,
      data: reporte
    });
  } catch (error) {
    console.error("Error en getHabitacionesMasUsadas:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   SERVICIOS MÁS VENDIDOS
   Usa: sp_reporte_servicios_mas_vendidos()
========================= */
exports.getServiciosMasVendidos = async (req, res) => {
  try {
    const [rows] = await pool.query("CALL sp_reporte_servicios_mas_vendidos()");
    
    const reporte = (rows[0] || []).map(r => ({
      nombre: r.nombre,
      cantidadVendida: r.cantidad_vendida,
      totalGenerado: parseFloat(r.total_generado) || 0
    }));
    
    res.json({
      success: true,
      data: reporte
    });
  } catch (error) {
    console.error("Error en getServiciosMasVendidos:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   OCUPACIÓN POR SUCURSAL
   Usa: sp_reporte_ocupacion_sucursal()
========================= */
exports.getOcupacionPorSucursal = async (req, res) => {
  try {
    const [rows] = await pool.query("CALL sp_reporte_ocupacion_sucursal()");
    
    const reporte = (rows[0] || []).map(r => ({
      sucursal: r.sucursal,
      totalHabitaciones: r.total_habitaciones,
      ocupadas: r.ocupadas,
      disponibles: r.disponibles,
      porcentajeOcupacion: r.total_habitaciones > 0 
        ? Math.round((r.ocupadas / r.total_habitaciones) * 100) 
        : 0
    }));
    
    res.json({
      success: true,
      data: reporte
    });
  } catch (error) {
    console.error("Error en getOcupacionPorSucursal:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   INGRESOS MENSUALES
   Usa: sp_reporte_ingresos_mensuales()
========================= */
exports.getIngresosMensuales = async (req, res) => {
  try {
    const [rows] = await pool.query("CALL sp_reporte_ingresos_mensuales()");
    
    // Mapeo de números de mes a nombres
    const nombresMeses = {
      1: "Enero", 2: "Febrero", 3: "Marzo", 4: "Abril",
      5: "Mayo", 6: "Junio", 7: "Julio", 8: "Agosto",
      9: "Septiembre", 10: "Octubre", 11: "Noviembre", 12: "Diciembre"
    };
    
    const reporte = (rows[0] || []).map(r => ({
      anio: r.anio,
      mes: r.mes,
      nombreMes: nombresMeses[r.mes] || r.mes,
      totalIngresos: parseFloat(r.total_ingresos) || 0
    }));
    
    res.json({
      success: true,
      data: reporte
    });
  } catch (error) {
    console.error("Error en getIngresosMensuales:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   INGRESOS POR RANGO DE FECHAS
   (Combinación personalizada)
========================= */
exports.getIngresosPorRango = async (req, res) => {
  try {
    const { fechaInicio, fechaFin } = req.query;
    
    if (!fechaInicio || !fechaFin) {
      return res.status(400).json({
        success: false,
        message: "Se requieren fechaInicio y fechaFin"
      });
    }
    
    const [rows] = await pool.query(
      `SELECT DATE(fecha) as fecha, 
              SUM(monto) as total_ingresado,
              COUNT(*) as cantidad_pagos
       FROM Pago
       WHERE DATE(fecha) BETWEEN ? AND ?
       GROUP BY DATE(fecha)
       ORDER BY fecha ASC`,
      [fechaInicio, fechaFin]
    );
    
    const reporte = rows.map(r => ({
      fecha: r.fecha,
      totalIngresado: parseFloat(r.total_ingresado) || 0,
      cantidadPagos: r.cantidad_pagos
    }));
    
    const totalGeneral = reporte.reduce((sum, r) => sum + r.totalIngresado, 0);
    
    res.json({
      success: true,
      fechaInicio,
      fechaFin,
      totalGeneral,
      data: reporte
    });
  } catch (error) {
    console.error("Error en getIngresosPorRango:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   DASHBOARD COMPLETO
   (Combina varios reportes para la página principal)
========================= */
exports.getDashboardCompleto = async (req, res) => {
  try {
    // 1. Dashboard general
    const [dashboardRows] = await pool.query("CALL sp_dashboard_general()");
    const dashboard = dashboardRows[0][0] || {};
    
    // 2. Clientes frecuentes (top 5)
    const [clientesRows] = await pool.query("CALL sp_reporte_clientes_frecuentes()");
    const clientesFrecuentes = (clientesRows[0] || []).slice(0, 5);
    
    // 3. Servicios más vendidos (top 5)
    const [serviciosRows] = await pool.query("CALL sp_reporte_servicios_mas_vendidos()");
    const serviciosTop = (serviciosRows[0] || []).slice(0, 5);
    
    // 4. Ocupación por sucursal
    const [ocupacionRows] = await pool.query("CALL sp_reporte_ocupacion_sucursal()");
    const ocupacion = ocupacionRows[0] || [];
    
    // 5. Ingresos últimos 7 días
    const ingresosSemana = [];
    for (let i = 6; i >= 0; i--) {
      const fecha = new Date();
      fecha.setDate(fecha.getDate() - i);
      const fechaStr = fecha.toISOString().split("T")[0];
      
      const [ingresoRows] = await pool.query("CALL sp_ingresos_por_fecha(?)", [fechaStr]);
      const total = ingresoRows[0] && ingresoRows[0][0] ? parseFloat(ingresoRows[0][0].total_ingresado) || 0 : 0;
      
      ingresosSemana.push({
        fecha: fechaStr,
        totalIngresado: total
      });
    }
    
    res.json({
      success: true,
      dashboard: {
        totalReservas: dashboard.total_reservas || 0,
        totalClientes: dashboard.total_clientes || 0,
        habitacionesOcupadas: dashboard.habitaciones_ocupadas || 0,
        ingresosTotales: parseFloat(dashboard.ingresos_totales) || 0,
        ventasServicios: parseFloat(dashboard.ventas_servicios) || 0
      },
      clientesFrecuentes,
      serviciosTop,
      ocupacionPorSucursal: ocupacion,
      ingresosUltimaSemana: ingresosSemana
    });
  } catch (error) {
    console.error("Error en getDashboardCompleto:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   RESUMEN EJECUTIVO
   (Métricas clave para reportes)
========================= */
exports.getResumenEjecutivo = async (req, res) => {
  try {
    // Total reservas por estado
    const [reservasEstado] = await pool.query(
      `SELECT estado, COUNT(*) as total 
       FROM Reserva 
       GROUP BY estado`
    );
    
    // Total habitaciones por estado
    const [habitacionesEstado] = await pool.query(
      `SELECT estado, COUNT(*) as total 
       FROM Habitacion 
       GROUP BY estado`
    );
    
    // Métodos de pago más usados
    const [metodosPago] = await pool.query(
      `SELECT metodo, COUNT(*) as cantidad, SUM(monto) as total
       FROM Pago
       GROUP BY metodo
       ORDER BY total DESC`
    );
    
    res.json({
      success: true,
      reservasPorEstado: reservasEstado,
      habitacionesPorEstado: habitacionesEstado,
      metodosPagoMasUsados: metodosPago.map(m => ({
        metodo: m.metodo,
        cantidad: m.cantidad,
        total: parseFloat(m.total) || 0
      }))
    });
  } catch (error) {
    console.error("Error en getResumenEjecutivo:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};