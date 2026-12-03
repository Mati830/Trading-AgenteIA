window.AgenteRiesgo = (() => {
  function evaluarCompra({
    posicionAbierta,
    conectado,
    perdidaDiaria,
    monto,
    minimoPar
  }) {
    if (posicionAbierta) {
      return { permitir: false, motivo: "Ya hay una posición abierta." };
    }

    if (!conectado) {
      return { permitir: false, motivo: "El flujo de precios no está conectado." };
    }

    if (
      !Number.isFinite(perdidaDiaria) ||
      perdidaDiaria >= ConfigRiesgo.perdidaDiariaMaxima
    ) {
      return { permitir: false, motivo: "Se alcanzó el límite diario de pérdidas." };
    }

    if (!Number.isFinite(monto) || !Number.isFinite(minimoPar)) {
      return { permitir: false, motivo: "Faltan datos válidos del monto o del mínimo del par." };
    }

    if (monto < minimoPar) {
      return { permitir: false, motivo: "El mínimo del par supera el monto permitido." };
    }

    return { permitir: true, motivo: "La operación cumple los controles de riesgo." };
  }

  return { evaluarCompra };
})();