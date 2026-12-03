const API_URL = "https://api.iolinversiones.com";

async function consultarCotizacion() {
  const usuario = process.env.IOL_USERNAME;
  const contrasena = process.env.IOL_PASSWORD;

  if (!usuario || !contrasena) {
    throw new Error("Faltan las credenciales en esta terminal.");
  }

  const respuestaToken = await fetch(`${API_URL}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "password",
      username: usuario,
      password: contrasena
    })
  });

  const resultadoToken = await respuestaToken.json();

  if (!respuestaToken.ok || !resultadoToken.data?.access_token) {
    throw new Error(
      `IOL no autorizó el acceso (HTTP ${respuestaToken.status}).`
    );
  }

  const token = resultadoToken.data.access_token;
  const urlCotizacion =
    `${API_URL}/broker/market-data/GGAL/quote?market=BCBA&term=T0`;

  const respuestaCotizacion = await fetch(urlCotizacion, {
    headers: { Authorization: `Bearer ${token}` }
  });

  const resultadoCotizacion = await respuestaCotizacion.json();

  if (!respuestaCotizacion.ok || !resultadoCotizacion.data) {
    throw new Error(
      `No se pudo obtener la cotización (HTTP ${respuestaCotizacion.status}).`
    );
  }

  const datos = resultadoCotizacion.data;

  console.log(`Cotización recibida de IOL para GGAL`);
  console.log(`Precio: ${datos.prices.current}`);
  console.log(`Variación: ${datos.change.percent}%`);
}

consultarCotizacion().catch(error => {
  console.error(error.message);
});