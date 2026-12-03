const estadoMercado = document.querySelector("#estado-mercado");
const botonGGAL = document.querySelector("#boton-ggal");
const resultadoCotizacion = document.querySelector("#resultado-cotizacion");

async function mostrarEstadoServidor() {
  try {
    const respuesta = await fetch("/api/estado");
    const datos = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error("No se pudo consultar el servidor.");
    }

    estadoMercado.textContent =
      `Servidor conectado · Modo: ${datos.modo} · IOL: ${datos.conexionIOL}`;
  } catch (error) {
    estadoMercado.textContent = "No se pudo conectar con el servidor local.";
  }
}

async function consultarGGAL() {
  botonGGAL.disabled = true;
  resultadoCotizacion.textContent = "Consultando cotización en IOL…";

  try {
    const respuesta = await fetch("/api/cotizacion?simbolo=GGAL");
    const datos = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(datos.error || "No se pudo obtener la cotización.");
    }

    const precio = new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
      maximumFractionDigits: 2
    }).format(datos.precio);

    const variacion = new Intl.NumberFormat("es-AR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(datos.variacion);

    const hora = new Date(datos.actualizado).toLocaleTimeString("es-AR");

    resultadoCotizacion.textContent =
      `GGAL · ${precio} · variación ${variacion}% · consultado a las ${hora}`;
  } catch (error) {
    resultadoCotizacion.textContent = error.message;
  } finally {
    botonGGAL.disabled = false;
  }
}

botonGGAL.addEventListener("click", consultarGGAL);
mostrarEstadoServidor();