const pool = require("../config/db");

/* =========================
   REGISTRAR PAGO
   Usa: sp_registrar_pago(p_idReserva, p_monto, p_metodoPago, p_observacion)
========================= */
exports.registrarPago = async (req, res) => {
  try {
    const { idReserva, monto, metodoPago, observacion } = req.body;

    if (!idReserva || !monto || !metodoPago) {
      return res.status(400).json({
        success: false,
        message: "Faltan datos: idReserva, monto y metodoPago son requeridos"
      });
    }

    if (monto <= 0) {
      return res.status(400).json({
        success: false,
        message: "El monto debe ser mayor a 0"
      });
    }

    // Obtener saldo pendiente para validar
    const [saldoRows] = await pool.query("CALL sp_saldo_pendiente_reserva(?)", [idReserva]);
    let saldoPendiente = saldoRows[0] && saldoRows[0][0] ? parseFloat(saldoRows[0][0].saldo_pendiente) || 0 : 0;
    
    if (saldoPendiente <= 0) {
      return res.status(400).json({
        success: false,
        message: `Esta reserva ya está pagada en su totalidad.`
      });
    }

    if (monto > saldoPendiente) {
      return res.status(400).json({
        success: false,
        message: `El monto no puede ser mayor al saldo pendiente ($${saldoPendiente.toFixed(2)})`
      });
    }

    const metodosValidos = ["Efectivo", "Tarjeta", "Transferencia", "Yape/Plin"];
    if (!metodosValidos.includes(metodoPago)) {
      return res.status(400).json({
        success: false,
        message: "Método de pago inválido"
      });
    }

    // IMPORTANTE: El SP espera p_metodoPago, pero la tabla tiene columna 'metodo'
    await pool.query("CALL sp_registrar_pago(?, ?, ?, ?)", [
      idReserva,
      monto,
      metodoPago,
      observacion || null
    ]);

    res.status(201).json({
      success: true,
      message: "Pago registrado correctamente"
    });
  } catch (error) {
    console.error("Error en registrarPago:", error);
    let mensaje = error.message;
    if (mensaje.includes("Monto inválido")) {
      mensaje = "El monto debe ser mayor a 0";
    } else if (mensaje.includes("Reserva no existe")) {
      mensaje = "La reserva no existe";
    }
    res.status(500).json({
      success: false,
      message: mensaje
    });
  }
};

/* =========================
   RESERVA CON SALDO PENDIENTE
========================= */
exports.getReservaParaPago = async (req, res) => {
  try {
    const { id } = req.params;

    const [reservaRows] = await pool.query("CALL sp_buscar_reserva(?)", [id]);

    if (!reservaRows[0] || reservaRows[0].length === 0) {
      return res.status(404).json({
        success: false,
        message: "Reserva no encontrada"
      });
    }

    const reserva = reservaRows[0][0];

    // Obtener total de servicios consumidos
    const [serviciosRows] = await pool.query("CALL sp_total_servicios_reserva(?)", [id]);
    const totalServicios = serviciosRows[0] && serviciosRows[0][0] ? parseFloat(serviciosRows[0][0].total_servicios) || 0 : 0;

    // Obtener total pagado usando la tabla directamente
    const [pagadoRows] = await pool.query(
      "SELECT IFNULL(SUM(monto), 0) as total FROM Pago WHERE idReserva = ?",
      [id]
    );
    let totalPagado = parseFloat(pagadoRows[0].total) || 0;

    const precioHospedaje = parseFloat(reserva.precio) || 0;
    const totalConsumido = precioHospedaje + totalServicios;
    let saldoPendiente = totalConsumido - totalPagado;
    saldoPendiente = Math.max(0, saldoPendiente);

    res.json({
      success: true,
      id: reserva.id,
      fecha: reserva.fecha,
      fechaEntrada: reserva.fechaEntrada,
      fechaSalida: reserva.fechaSalida,
      estado: reserva.estado,
      precioHospedaje: precioHospedaje,
      totalServicios: totalServicios,
      totalConsumido: totalConsumido,
      totalPagado: totalPagado,
      saldoPendiente: saldoPendiente,
      cliente: reserva.cliente,
      habitacion: reserva.habitacion
    });
  } catch (error) {
    console.error("Error en getReservaParaPago:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   HISTORIAL DE PAGOS POR RESERVA
   Usa: sp_historial_pagos_reserva(p_idReserva)
========================= */
exports.getHistorialByReserva = async (req, res) => {
  try {
    const { idReserva } = req.params;

    const [rows] = await pool.query("CALL sp_historial_pagos_reserva(?)", [idReserva]);

    const pagos = (rows[0] || []).map(p => ({
      id: p.id,
      fecha: p.fecha,
      monto: parseFloat(p.monto),
      metodoPago: p.metodo,  // La columna se llama 'metodo', no 'metodoPago'
      observacion: p.observacion,
      estado: p.estado
    }));

    res.json(pagos);
  } catch (error) {
    console.error("Error en getHistorialByReserva:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   TOTAL PAGADO POR RESERVA
========================= */
exports.getTotalPagadoByReserva = async (req, res) => {
  try {
    const { idReserva } = req.params;

    const [rows] = await pool.query(
      "SELECT IFNULL(SUM(monto), 0) as total FROM Pago WHERE idReserva = ?",
      [idReserva]
    );
    const total = parseFloat(rows[0].total) || 0;

    res.json({
      success: true,
      totalPagado: total
    });
  } catch (error) {
    console.error("Error en getTotalPagadoByReserva:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   SALDO PENDIENTE POR RESERVA
========================= */
exports.getSaldoPendiente = async (req, res) => {
  try {
    const { idReserva } = req.params;

    const [serviciosRows] = await pool.query("CALL sp_total_servicios_reserva(?)", [idReserva]);
    const totalServicios = serviciosRows[0] && serviciosRows[0][0] ? parseFloat(serviciosRows[0][0].total_servicios) || 0 : 0;

    const [reservaRows] = await pool.query("SELECT precio FROM Reserva WHERE id = ?", [idReserva]);
    const precioHospedaje = reservaRows[0] ? parseFloat(reservaRows[0].precio) || 0 : 0;

    const [pagadoRows] = await pool.query(
      "SELECT IFNULL(SUM(monto), 0) as total FROM Pago WHERE idReserva = ?",
      [idReserva]
    );
    let totalPagado = parseFloat(pagadoRows[0].total) || 0;

    const totalConsumido = precioHospedaje + totalServicios;
    let saldoPendiente = totalConsumido - totalPagado;
    saldoPendiente = Math.max(0, saldoPendiente);

    res.json({
      success: true,
      saldoPendiente: saldoPendiente,
      totalConsumido: totalConsumido,
      totalPagado: totalPagado
    });
  } catch (error) {
    console.error("Error en getSaldoPendiente:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   ESTADO DE CUENTA COMPLETO
========================= */
exports.getEstadoCuenta = async (req, res) => {
  try {
    const { idReserva } = req.params;

    const [rows] = await pool.query("CALL sp_estado_cuenta_reserva(?)", [idReserva]);

    if (!rows[0] || rows[0].length === 0) {
      return res.status(404).json({
        success: false,
        message: "Reserva no encontrada"
      });
    }

    const data = rows[0][0];
    let saldo = parseFloat(data.saldo);
    saldo = Math.max(0, saldo);

    res.json({
      success: true,
      reserva: data.reserva,
      hospedaje: parseFloat(data.hospedaje),
      servicios: parseFloat(data.servicios),
      totalConsumido: parseFloat(data.total_consumido),
      totalPagado: parseFloat(data.total_pagado),
      saldo: saldo
    });
  } catch (error) {
    console.error("Error en getEstadoCuenta:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   REPORTE DE CAJA DIARIA
========================= */
exports.getCajaDiaria = async (req, res) => {
  try {
    const { fecha } = req.query;
    const fechaBuscar = fecha || new Date().toISOString().split("T")[0];

    const [rows] = await pool.query("CALL sp_reporte_caja_diaria(?)", [fechaBuscar]);

    const reporte = (rows[0] || []).map(r => ({
      fecha: r.fecha,
      metodoPago: r.metodoPago,
      operaciones: r.operaciones,
      total: parseFloat(r.total)
    }));

    const totalGeneral = reporte.reduce((sum, r) => sum + r.total, 0);

    res.json({
      success: true,
      fecha: fechaBuscar,
      detalle: reporte,
      totalGeneral: totalGeneral
    });
  } catch (error) {
    console.error("Error en getCajaDiaria:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* =========================
   RESERVAS ACTIVAS
========================= */
exports.getReservasActivas = async (req, res) => {
  try {
    const [rows] = await pool.query("CALL sp_reservas_activas()");

    const reservas = (rows[0] || []).map(r => ({
      id: r.id,
      cliente: r.cliente,
      docIdCliente: r.docIdCliente,
      idHabitacion: r.idHabitacion,
      fechaEntrada: r.fechaEntrada,
      fechaSalida: r.fechaSalida,
      estado: r.estado,
      precio: parseFloat(r.precio)
    }));

    res.json(reservas);
  } catch (error) {
    console.error("Error en getReservasActivas:", error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};