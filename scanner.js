(() => {
  const API = "https://data-api.binance.vision/api/v3";
  const VOLUMEN_MINIMO_24H = 1_000_000;
  const SPREAD_MAXIMO = 0.2;

  const stablecoins = new Set([
    "USDC", "FDUSD", "BUSD", "TUSD", "USDP", "DAI",
    "USDE", "USD1", "USTC", "PYUSD", "U", "RLUSD"
  ]);

  const productosEspeciales = new Set(["RWUSD", "BFUSD"]);
  const pares = new Map();
  const mercado = new Map();
  const libros = new Map();
  const CLAVE_CARTERA = "orbita-cartera-simulada";

  let cartera;
  try {
    cartera = JSON.parse(localStorage.getItem(CLAVE_CARTERA)) || {
      efectivo: 10,
      posicion: null,
      historial: []
    };
  } catch {
    cartera = { efectivo: 10, posicion: null, historial: [] };
  }
  function fechaLocal() {
    const ahora = new Date();
    const mes = String(ahora.getMonth() + 1).padStart(2, "0");
    const dia = String(ahora.getDate()).padStart(2, "0");
    return `${ahora.getFullYear()}-${mes}-${dia}`;
  }

  function verificarDia() {
    const hoy = fechaLocal();

    if (cartera.dia !== hoy) {
      cartera.dia = hoy;
      cartera.perdidaDiaria = 0;
    }

    if (!Number.isFinite(cartera.perdidaDiaria)) {
      cartera.perdidaDiaria = 0;
    }

    guardarCartera();
  }

  verificarDia();

  function obtenerTasaComision() {
    const campo = document.querySelector("#comision-simulada");
    const texto = campo?.value?.trim();
    const porcentaje = texto === "" ? 0.1 : Number(texto);

    if (!Number.isFinite(porcentaje) || porcentaje < 0) {
      return 0.001;
    }

    return porcentaje / 100;
  }

  function guardarCartera() {
    localStorage.setItem(CLAVE_CARTERA, JSON.stringify(cartera));
  }

  function mostrarCartera() {
    const saldo = document.querySelector("#paper-balance");
    const posicion = document.querySelector("#paper-position");
    const estado = document.querySelector("#paper-status");
    const historial = document.querySelector("#paper-history");

    if (!saldo || !posicion || !estado || !historial) return;

    const abierta = cartera.posicion;
    const precioActual = abierta
      ? mercado.get(abierta.simbolo)?.precio || abierta.precioEntrada
      : 0;
    const valorActual = abierta ? abierta.cantidad * precioActual : 0;
    const tasaComision = obtenerTasaComision();
    const comisionVentaEstimada = abierta
      ? valorActual * tasaComision
      : 0;

    const total =
      cartera.efectivo + valorActual - comisionVentaEstimada;

    saldo.textContent =
      `${cartera.efectivo.toLocaleString("es-AR", { minimumFractionDigits: 2 })} USDT libres · ` +
      `cartera: ${total.toLocaleString("es-AR", { minimumFractionDigits: 2 })} USDT`;

    if (abierta) {
      const comisionCompra = abierta.comisionCompra || 0;
      const resultado =
        valorActual -
        abierta.monto -
        comisionCompra -
        comisionVentaEstimada;
      const baseInvertida = abierta.monto + comisionCompra;
      const porcentaje = baseInvertida
        ? (resultado / baseInvertida) * 100
        : 0;

      posicion.textContent =
        `Posición simulada: ${abierta.simbolo} · entrada ${abierta.precioEntrada} USDT · ` +
        `resultado actual ${resultado.toFixed(4)} USDT (${porcentaje.toFixed(2)} %).`;
      estado.textContent =
        `Compra simulada abierta. Venta automática activa: ` +
        `stop loss -${ConfigRiesgo.stopLossPorcentaje} % / ` +
        `take profit +${ConfigRiesgo.takeProfitPorcentaje} %. ` +
        "Resultado estimado: descuenta la comisión de compra registrada y estima la comisión de venta.";
    } else {
      posicion.textContent = "Sin posición abierta.";

      if (!estado.textContent.trim()) {
        estado.textContent = "Esperando una señal válida para simular la compra.";
      }
    }

    historial.replaceChildren();

    for (const operacion of cartera.historial.slice(0, 10)) {
      const linea = document.createElement("p");
      linea.textContent =
        `${operacion.fecha} · Compra simulada de ${operacion.simbolo} ` +
        `por ${operacion.monto.toFixed(2)} USDT`;
      historial.append(linea);
    }

    guardarCartera();
  }

  function simularCompra(oportunidad) {
    verificarDia();

    const precio = mercado.get(oportunidad.simbolo)?.precio;
    const reglasPar = pares.get(oportunidad.simbolo);

    if (!precio || !reglasPar) return false;

    const riesgoMaximo =
      cartera.efectivo * ConfigRiesgo.riesgoPorOperacionPorcentaje;
    const tasaComision = obtenerTasaComision();
    const monto = Math.min(
      ConfigRiesgo.capitalMaximoPorOperacion,
      riesgoMaximo / (ConfigRiesgo.stopLossPorcentaje / 100),
      cartera.efectivo / (1 + tasaComision)
    );
    const comisionCompra = monto * tasaComision;

    const decision = AgenteRiesgo.evaluarCompra({
      posicionAbierta: Boolean(cartera.posicion),
      conectado,
      perdidaDiaria: cartera.perdidaDiaria,
      monto,
      minimoPar: reglasPar.minimo
    });

    if (!decision.permitir) {
      document.querySelector("#paper-status").textContent =
        `No compró ${oportunidad.simbolo}: ${decision.motivo}`;
      return false;
    }

    const formatoDecision =
      ContratoAgentes.validarDecisionRiesgo(decision);

    if (!formatoDecision.valido) {
      document.querySelector("#paper-status").textContent =
        `Bloqueo de seguridad: ${formatoDecision.errores.join(" ")}`;
      return false;
    }

    cartera.efectivo -= monto + comisionCompra;
    cartera.posicion = {
      simbolo: oportunidad.simbolo,
      monto,
      comisionCompra,
      cantidad: monto / precio,
      precioEntrada: precio,
      fecha: new Date().toLocaleString("es-AR")
    };

    cartera.historial.unshift({
      simbolo: oportunidad.simbolo,
      monto,
      fecha: cartera.posicion.fecha
    });

    mostrarCartera();
    return true;
  }

  const estadoScanner = document.querySelector("#scanner-status");
  const resultadosScanner = document.querySelector("#scanner-results");

  let conectado = false;
  let esperaReconectar = 3000;

  async function pedir(endpoint) {
    const respuesta = await fetch(`${API}/${endpoint}`, { cache: "no-store" });
    if (!respuesta.ok) {
      throw new Error(`Binance respondió ${respuesta.status}`);
    }
    return respuesta.json();
  }

  function guardarTicker(ticker) {
    const simbolo = ticker.s || ticker.symbol;
    if (!pares.has(simbolo)) return;

    const precio = Number(ticker.c || ticker.lastPrice);
    const apertura = Number(ticker.o || ticker.openPrice);
    const volumen = Number(ticker.q || ticker.quoteVolume);

    if (!precio || !apertura || !Number.isFinite(volumen)) return;

    mercado.set(simbolo, {
      precio,
      volumen,
      variacion: ((precio - apertura) / apertura) * 100
    });
    monitorearSalida();
    mostrarCartera();
  }

  async function cargarLibros() {
    try {
      const librosRecibidos = await pedir("ticker/bookTicker");

      for (const libro of librosRecibidos) {
        if (pares.has(libro.symbol)) {
          libros.set(libro.symbol, {
            compra: Number(libro.bidPrice),
            venta: Number(libro.askPrice)
          });
        }
      }

      mostrarPares();
    } catch (error) {
      estadoScanner.textContent =
        `No pude actualizar spreads: ${error.message}`;
    }
  }

  function mostrarPares() {
    const candidatos = [];

    for (const [simbolo, info] of pares) {
      const datos = mercado.get(simbolo);
      const libro = libros.get(simbolo);

      if (!datos || !libro || !libro.compra || !libro.venta) continue;
      if (datos.volumen < VOLUMEN_MINIMO_24H) continue;

      const medio = (libro.compra + libro.venta) / 2;
      const spread = ((libro.venta - libro.compra) / medio) * 100;

      if (spread > SPREAD_MAXIMO) continue;

      candidatos.push({ simbolo, info, datos, spread });
    }

    candidatos.sort((a, b) => b.datos.volumen - a.datos.volumen);

    estadoScanner.textContent =
      `${conectado ? "Precios en vivo" : "Conectando precios"} · ` +
      `${pares.size} pares revisados · ${candidatos.length} pasan los filtros`;

    resultadosScanner.replaceChildren();

    if (candidatos.length === 0) {
      const mensaje = document.createElement("p");
      mensaje.textContent = "Todavía no hay pares que cumplan todos los filtros.";
      resultadosScanner.append(mensaje);
      return;
    }

    for (const candidato of candidatos.slice(0, 20)) {
      const tarjeta = document.createElement("article");
      tarjeta.className = "moneda";

      const nombre = document.createElement("div");
      nombre.textContent = `${candidato.info.base} / USDT`;

      const datos = document.createElement("div");
      datos.className = "subtitulo";
      datos.textContent =
        `Precio: ${candidato.datos.precio.toLocaleString("es-AR")} USDT · ` +
        `Volumen 24 h: ${Math.round(candidato.datos.volumen).toLocaleString("es-AR")} USDT · ` +
        `Spread: ${candidato.spread.toFixed(3)} %`;

      tarjeta.append(nombre, datos);
      resultadosScanner.append(tarjeta);
    }
  }
  function simularVenta(motivo, precio) {
    const posicion = cartera.posicion;
    if (!posicion || !precio) return;

    const recibidoBruto = posicion.cantidad * precio;
    const tasaComision = obtenerTasaComision();
    const comisionVenta = recibidoBruto * tasaComision;
    const recibidoNeto = recibidoBruto - comisionVenta;
    const resultado =
      recibidoNeto - posicion.monto - (posicion.comisionCompra || 0);

    verificarDia();

    verificarDia();

    if (resultado < 0) {
      cartera.perdidaDiaria += Math.abs(resultado);
      guardarCartera();
    }

    cartera.efectivo += recibidoNeto;
    cartera.posicion = null;
    cartera.mensaje =
      `Venta simulada (${motivo}). Resultado neto: ` +
      `${resultado.toFixed(4)} USDT.`;

    cartera.historial.unshift({
      tipo: "Venta",
      simbolo: posicion.simbolo,
      monto: recibidoNeto,
      comisionVenta,
      resultado,
      fecha: new Date().toLocaleString("es-AR")
    });

    mostrarCartera();
  }

  function monitorearSalida() {
    const posicion = cartera.posicion;
    if (!posicion) return;

    const precio = mercado.get(posicion.simbolo)?.precio;
    if (!precio) return;

    const cambio =
      ((precio - posicion.precioEntrada) / posicion.precioEntrada) * 100;

    if (cambio <= -ConfigRiesgo.stopLossPorcentaje) {
      simularVenta(
        `stop loss de -${ConfigRiesgo.stopLossPorcentaje} %`,
        precio
      );
    } else if (cambio >= ConfigRiesgo.takeProfitPorcentaje) {
      simularVenta(
        `take profit de +${ConfigRiesgo.takeProfitPorcentaje} %`,
        precio
      );
    }
  }

  async function analizarSenales() {
    const estado = document.querySelector("#signal-status");
    const resultados = document.querySelector("#signal-results");
    const elegibles = [];

    for (const [simbolo] of pares) {
      const datos = mercado.get(simbolo);
      const libro = libros.get(simbolo);

      if (!datos || !libro || !libro.compra || !libro.venta) continue;

      const medio = (libro.compra + libro.venta) / 2;
      const spread = ((libro.venta - libro.compra) / medio) * 100;

      if (datos.volumen >= VOLUMEN_MINIMO_24H && spread <= SPREAD_MAXIMO) {
        elegibles.push(simbolo);
      }
    }

    estado.textContent = `Analizando ${elegibles.length} pares…`;
    resultados.replaceChildren();

    const oportunidades = [];
    let siguiente = 0;
    let revisados = 0;
    let errores = 0;

    async function revisarPar(simbolo) {
      const velas = await pedir(
        `klines?symbol=${simbolo}&interval=15m&limit=60`
      );

      // Ignora la vela que todavía está abierta.
      const cerradas = velas.filter(
        vela => Number(vela[6]) < Date.now()
      );

      if (cerradas.length < 51) return;

      const cierres = cerradas.map(vela => Number(vela[4]));
      const volumenes = cerradas.map(vela => Number(vela[5]));
      const datos = mercado.get(simbolo);

      const analisis = AnalistaMercado.analizarVelas({
        simbolo,
        cierres,
        volumenes,
        precioActual: datos?.precio,
        volumen24h: datos?.volumen
      });

      if (analisis?.cumpleReglas) {
        oportunidades.push(analisis);
      }
    }

    async function trabajador() {
      while (siguiente < elegibles.length) {
        const simbolo = elegibles[siguiente++];

        try {
          await revisarPar(simbolo);
        } catch {
          errores++;
        }

        revisados++;
        if (revisados % 25 === 0) {
          estado.textContent =
            `Analizando velas: ${revisados}/${elegibles.length} pares…`;
        }
      }
    }

    const cantidadTrabajadores = Math.min(8, elegibles.length);
    await Promise.all(
      Array.from({ length: cantidadTrabajadores }, () => trabajador())
    );

    // Primero muestra mayor aumento de volumen; después, mayor volumen de 24 h.
    oportunidades.sort(
      (a, b) =>
        b.impulsoVolumen - a.impulsoVolumen ||
        b.volumen24h - a.volumen24h
    );

    if (oportunidades.length > 0 && !cartera.posicion) {
      for (const oportunidad of oportunidades) {
        if (simularCompra(oportunidad)) break;
      }
    }

    if (oportunidades.length === 0) {
      estado.textContent =
        `Análisis terminado: no hubo señales que cumplieran todas las reglas.${errores ? ` No se pudieron consultar ${errores} pares.` : ""}`;
      return;
    }

    estado.textContent =
      `Análisis terminado: ${oportunidades.length} señales.` +
      (errores ? ` No se pudieron consultar ${errores} pares.` : "");

    for (const oportunidad of oportunidades.slice(0, 20)) {
      const tarjeta = document.createElement("article");
      tarjeta.className = "moneda";

      const nombre = document.createElement("strong");
      nombre.textContent = `${oportunidad.simbolo} · posible compra`;

      const detalle = document.createElement("div");
      detalle.className = "subtitulo";
      detalle.textContent =
        `RSI: ${oportunidad.rsi.toFixed(1)} · ` +
        `Volumen: ${oportunidad.impulsoVolumen.toFixed(2)}× el promedio · ` +
        `Precio: ${oportunidad.precio.toLocaleString("es-AR", { maximumFractionDigits: 8 })} USDT`;

      const explicacion = document.createElement("div");
      explicacion.className = "subtitulo";
      explicacion.textContent =
        `Coincidencia con reglas: ${oportunidad.confianza}% · ` +
        oportunidad.motivos.join(" ");

      tarjeta.append(nombre, detalle, explicacion);
      resultados.append(tarjeta);
    }
  }

  async function iniciarScanner() {
    try {
      estadoScanner.textContent = "Cargando pares y reglas de Binance…";

      const [infoExchange, tickers, librosIniciales] = await Promise.all([
        pedir("exchangeInfo"),
        pedir("ticker/24hr"),
        pedir("ticker/bookTicker")
      ]);

      for (const simbolo of infoExchange.symbols) {
        if (
          simbolo.status !== "TRADING" ||
          simbolo.quoteAsset !== "USDT" ||
          simbolo.isSpotTradingAllowed === false ||
          stablecoins.has(simbolo.baseAsset) ||
          productosEspeciales.has(simbolo.baseAsset) ||
          (simbolo.baseAsset.endsWith("B") && simbolo.baseAsset !== "BNB") ||
          /(UP|DOWN|BULL|BEAR)$/.test(simbolo.baseAsset)
        ) continue;
        const reglaMinima = simbolo.filters.find(
          regla => regla.filterType === "NOTIONAL" ||
            regla.filterType === "MIN_NOTIONAL"
        );

        const minimo = Number(reglaMinima?.minNotional);

        if (!minimo || minimo > ConfigRiesgo.capitalMaximoPorOperacion) continue;

        pares.set(simbolo.symbol, {
          base: simbolo.baseAsset,
          minimo
        });
      }

      tickers.forEach(guardarTicker);

      for (const libro of librosIniciales) {
        if (pares.has(libro.symbol)) {
          libros.set(libro.symbol, {
            compra: Number(libro.bidPrice),
            venta: Number(libro.askPrice)
          });
        }
      }

      mostrarPares();
      conectarPrecios();
      analizarSenales();
      setInterval(analizarSenales, 15 * 60 * 1000);

      setInterval(cargarLibros, 30_000);
      setInterval(async () => {
        try {
          (await pedir("ticker/24hr")).forEach(guardarTicker);
          mostrarPares();
        } catch (error) {
          estadoScanner.textContent = `Error al actualizar precios: ${error.message}`;
        }
      }, 60_000);
    } catch (error) {
      estadoScanner.textContent = `No pude iniciar el scanner: ${error.message}`;
    }
  }

  function conectarPrecios() {
    const socket = new WebSocket(
      "wss://stream.binance.com:9443/ws/!miniTicker@arr"
    );

    socket.onopen = () => {
      conectado = true;
      esperaReconectar = 3000;
      mostrarPares();
    };

    socket.onmessage = evento => {
      try {
        const actualizaciones = JSON.parse(evento.data);
        actualizaciones.forEach(guardarTicker);
        mostrarPares();
      } catch {
        estadoScanner.textContent = "Llegaron datos con formato inesperado.";
      }
    };

    socket.onclose = () => {
      conectado = false;
      mostrarPares();
      setTimeout(conectarPrecios, esperaReconectar);
      esperaReconectar = Math.min(esperaReconectar * 2, 30_000);
    };

    socket.onerror = () => socket.close();
  }

  iniciarScanner();
})();