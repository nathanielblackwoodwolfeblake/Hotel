const pool = require("../config/db");

/* =========================
   LISTAR SERVICIOS
========================= */
exports.getAll = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT id, tipo, descripcion, estado
      FROM Servicio
      ORDER BY descripcion
    `);

    res.json(rows);
  } catch (error) {
    console.error("Error en getAll servicios:", error);
    res.status(500).json({ error: error.message });
  }
};

/* =========================
   BUSCAR POR ID
========================= */
exports.getById = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query(`
      SELECT id, tipo, descripcion, estado
      FROM Servicio
      WHERE id = ?
    `, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        message: "Servicio no encontrado"
      });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error("Error en getById servicio:", error);
    res.status(500).json({ error: error.message });
  }
};

/* =========================
   CREAR SERVICIO
   NOTA: La tabla usa 'tipo' y 'descripcion', no 'nombre'
========================= */
exports.create = async (req, res) => {
  try {
    const { tipo, descripcion, precio } = req.body;
    
    // La tabla Servicio no tiene campo 'precio', solo 'tipo', 'descripcion', 'estado'
    // El precio se maneja en DetalleServicio
    const [result] = await pool.query(`
      INSERT INTO Servicio(tipo, descripcion, estado)
      VALUES(?, ?, 'ACTIVO')
    `, [tipo, descripcion]);

    res.status(201).json({
      message: "Servicio creado",
      id: result.insertId
    });
  } catch (error) {
    console.error("Error en create servicio:", error);
    res.status(500).json({ error: error.message });
  }
};

/* =========================
   ACTUALIZAR SERVICIO
========================= */
exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { tipo, descripcion, estado } = req.body;

    await pool.query(`
      UPDATE Servicio
      SET tipo=?,
          descripcion=?,
          estado=?
      WHERE id=?
    `, [tipo, descripcion, estado, id]);

    res.json({
      message: "Servicio actualizado"
    });
  } catch (error) {
    console.error("Error en update servicio:", error);
    res.status(500).json({ error: error.message });
  }
};

/* =========================
   ELIMINAR SERVICIO
========================= */
exports.remove = async (req, res) => {
  try {
    const { id } = req.params;

    // Verificar si tiene consumos asociados
    const [consumos] = await pool.query(
      "SELECT COUNT(*) as total FROM DetalleServicio WHERE idServicio = ?",
      [id]
    );

    if (consumos[0].total > 0) {
      return res.status(400).json({
        message: `No se puede eliminar el servicio porque tiene ${consumos[0].total} consumos asociados. Desactívelo en su lugar.`
      });
    }

    await pool.query("DELETE FROM Servicio WHERE id = ?", [id]);

    res.json({
      message: "Servicio eliminado"
    });
  } catch (error) {
    console.error("Error en remove servicio:", error);
    res.status(500).json({ error: error.message });
  }
};

/* =========================
   REGISTRAR CONSUMO
   Usa: sp_agregar_servicio_reserva (recomendado)
========================= */
exports.consumo = async (req, res) => {
  try {
    const { idReserva, idServicio, cantidad } = req.body;

    // Verificar que el servicio existe y está activo
    const [servicio] = await pool.query(
      "SELECT id, estado FROM Servicio WHERE id = ?",
      [idServicio]
    );

    if (servicio.length === 0) {
      return res.status(404).json({
        message: "Servicio no existe"
      });
    }

    if (servicio[0].estado !== 'ACTIVO') {
      return res.status(400).json({
        message: "El servicio no está activo"
      });
    }

    // Usar el procedimiento almacenado sp_agregar_servicio_reserva
    await pool.query("CALL sp_agregar_servicio_reserva(?, ?, ?)", [
      idReserva,
      idServicio,
      cantidad
    ]);

    res.status(201).json({
      message: "Consumo registrado correctamente"
    });
  } catch (error) {
    console.error("Error en consumo servicio:", error);
    let mensaje = error.message;
    if (mensaje.includes("Servicio no existe")) {
      mensaje = "El servicio no existe";
    } else if (mensaje.includes("Servicio inactivo")) {
      mensaje = "El servicio no está activo";
    } else if (mensaje.includes("Reserva no existe")) {
      mensaje = "La reserva no existe";
    }
    res.status(500).json({ error: mensaje });
  }
};

/* =========================
   SERVICIOS POR RESERVA (DETALLE)
   Usa: sp_detalle_servicios_reserva
========================= */
exports.getByReserva = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query("CALL sp_detalle_servicios_reserva(?)", [id]);

    // Mapear resultados para el frontend
    const consumos = (rows[0] || []).map(c => ({
      id: c.id,
      nombre: c.nombre,
      cantidad: c.cantidad,
      precioUnitario: parseFloat(c.precioUnitario),
      subtotal: parseFloat(c.subtotal),
      fecha: c.fecha
    }));

    res.json(consumos);
  } catch (error) {
    console.error("Error en getByReserva servicios:", error);
    res.status(500).json({ error: error.message });
  }
};

/* =========================
   TOTAL SERVICIOS POR RESERVA
   Usa: sp_total_servicios_reserva
========================= */
exports.totalReserva = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query("CALL sp_total_servicios_reserva(?)", [id]);
    const total = rows[0] && rows[0][0] ? parseFloat(rows[0][0].total_servicios) || 0 : 0;

    res.json({ total });
  } catch (error) {
    console.error("Error en totalReserva servicios:", error);
    res.status(500).json({ error: error.message });
  }
};

/* =========================
   ELIMINAR CONSUMO (DetalleServicio)
========================= */
exports.deleteConsumo = async (req, res) => {
  try {
    const { id } = req.params;

    await pool.query("DELETE FROM DetalleServicio WHERE id = ?", [id]);

    res.json({
      message: "Consumo eliminado correctamente"
    });
  } catch (error) {
    console.error("Error en deleteConsumo:", error);
    res.status(500).json({ error: error.message });
  }
};

/* =========================
   CAMBIAR ESTADO DEL SERVICIO
   Usa: sp_cambiar_estado_servicio
========================= */
exports.changeEstado = async (req, res) => {
  try {
    const { id } = req.params;
    const { estado } = req.body;

    const estadosValidos = ['ACTIVO', 'INACTIVO'];
    if (!estadosValidos.includes(estado)) {
      return res.status(400).json({
        message: "Estado inválido. Use ACTIVO o INACTIVO"
      });
    }

    await pool.query("CALL sp_cambiar_estado_servicio(?, ?)", [id, estado]);

    res.json({
      message: `Estado cambiado a ${estado} correctamente`
    });
  } catch (error) {
    console.error("Error en changeEstado servicio:", error);
    res.status(500).json({ error: error.message });
  }
};

/* =========================
   OBTENER SOLO SERVICIOS ACTIVOS
========================= */
exports.getActivos = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT id, tipo, descripcion
      FROM Servicio
      WHERE estado = 'ACTIVO'
      ORDER BY descripcion
    `);

    res.json(rows);
  } catch (error) {
    console.error("Error en getActivos servicios:", error);
    res.status(500).json({ error: error.message });
  }
};