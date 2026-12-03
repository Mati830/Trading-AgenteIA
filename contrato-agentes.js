window.ContratoAgentes = (() => {
  const conclusionesValidas = [
    "favorable",
    "neutral",
    "desfavorable"
  ];

  function validarAnalisis(resultado) {
    const errores = [];

    if (!resultado || typeof resultado !== "object") {
      return { valido: false, errores: ["El resultado debe ser un objeto."] };
    }

    if (!resultado.agente || typeof resultado.agente !== "string") {
      errores.push("Falta el nombre del agente.");
    }

    if (!resultado.simbolo || typeof resultado.simbolo !== "string") {
      errores.push("Falta el símbolo analizado.");
    }

    if (!conclusionesValidas.includes(resultado.conclusion)) {
      errores.push("La conclusión no es válida.");
    }

    if (!Array.isArray(resultado.motivos)) {
      errores.push("Los motivos deben ser una lista.");
    }

    if (
      !Number.isFinite(resultado.confianza) ||
      resultado.confianza < 0 ||
      resultado.confianza > 100
    ) {
      errores.push("La confianza debe estar entre 0 y 100.");
    }

    if (
      !resultado.fechaAnalisis ||
      Number.isNaN(Date.parse(resultado.fechaAnalisis))
    ) {
      errores.push("La fecha del análisis no es válida.");
    }

    if (!Array.isArray(resultado.fuentes)) {
      errores.push("Las fuentes deben ser una lista.");
    }

    return {
      valido: errores.length === 0,
      errores
    };
  }

  function validarDecisionRiesgo(decision) {
    const errores = [];

    if (!decision || typeof decision.permitir !== "boolean") {
      errores.push("La decisión debe indicar permitir: true o false.");
    }

    if (!decision || typeof decision.motivo !== "string") {
      errores.push("Falta el motivo de la decisión.");
    }

    return {
      valido: errores.length === 0,
      errores
    };
  }

  return {
    validarAnalisis,
    validarDecisionRiesgo
  };
})();