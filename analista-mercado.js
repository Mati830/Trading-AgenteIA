window.AnalistaMercado = (() => {
  function calcularEMA(valores, periodo) {
    const factor = 2 / (periodo + 1);
    let ema =
      valores.slice(0, periodo).reduce((suma, n) => suma + n, 0) /
      periodo;

    for (let i = periodo; i < valores.length; i++) {
      ema = valores[i] * factor + ema * (1 - factor);
    }

    return ema;
  }

  function calcularRSI(valores, periodo = 14) {
    let subidas = 0;
    let bajadas = 0;

    for (let i = 1; i <= periodo; i++) {
      const cambio = valores[i] - valores[i - 1];
      subidas += Math.max(cambio, 0);
      bajadas += Math.max(-cambio, 0);
    }

    let promedioSubidas = subidas / periodo;
    let promedioBajadas = bajadas / periodo;

    for (let i = periodo + 1; i < valores.length; i++) {
      const cambio = valores[i] - valores[i - 1];

      promedioSubidas =
        (promedioSubidas * (periodo - 1) + Math.max(cambio, 0)) /
        periodo;

      promedioBajadas =
        (promedioBajadas * (periodo - 1) + Math.max(-cambio, 0)) /
        periodo;
    }

    if (promedioBajadas === 0) return 100;

    const fuerzaRelativa = promedioSubidas / promedioBajadas;
    return 100 - 100 / (1 + fuerzaRelativa);
  }

  function analizarVelas({
    simbolo,
    cierres,
    volumenes,
    precioActual,
    volumen24h
  }) {
    if (
      !Array.isArray(cierres) ||
      !Array.isArray(volumenes) ||
      cierres.length < 51 ||
      volumenes.length !== cierres.length
    ) {
      return null;
    }

    const ema20 = calcularEMA(cierres, 20);
    const ema50 = calcularEMA(cierres, 50);
    const rsi = calcularRSI(cierres, 14);

    const volumenActual = volumenes.at(-1);
    const ultimos20 = volumenes.slice(-21, -1);
    const promedioVolumen =
      ultimos20.reduce((suma, n) => suma + n, 0) / ultimos20.length;

    if (!promedioVolumen) return null;

    const impulsoVolumen = volumenActual / promedioVolumen;
    const ultimoCierre = cierres.at(-1);

    const reglas = [
      ema20 > ema50,
      ultimoCierre > ema20,
      rsi >= 50 && rsi <= 68,
      impulsoVolumen >= 1.5
    ];

    const motivos = [
      reglas[0]
        ? "EMA20 está por encima de EMA50."
        : "EMA20 no está por encima de EMA50.",
      reglas[1]
        ? "El último cierre está por encima de EMA20."
        : "El último cierre no está por encima de EMA20.",
      reglas[2]
        ? "RSI está dentro del rango establecido, entre 50 y 68."
        : "RSI está fuera del rango establecido, entre 50 y 68.",
      reglas[3]
        ? "El volumen supera 1,5 veces su promedio."
        : "El volumen no llega a 1,5 veces su promedio."
    ];

    const reglasCumplidas = reglas.filter(Boolean).length;
    const cumpleReglas = reglasCumplidas === reglas.length;

    const resultado = {
      agente: "analista-mercado",
      simbolo,
      conclusion: cumpleReglas
        ? "favorable"
        : reglasCumplidas >= 2
          ? "neutral"
          : "desfavorable",
      motivos,
      confianza: Math.round((reglasCumplidas / reglas.length) * 100),
      fechaAnalisis: new Date().toISOString(),
      fuentes: ["Binance Spot: velas cerradas de 15 minutos"],
      cumpleReglas,
      rsi,
      impulsoVolumen,
      precio: precioActual || ultimoCierre,
      volumen24h: volumen24h || 0
    };

    const validacion = ContratoAgentes.validarAnalisis(resultado);

    if (!validacion.valido) {
      throw new Error(validacion.errores.join(" "));
    }

    return resultado;
  }

  return { analizarVelas };
})();