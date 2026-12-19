import Head from "next/head";
import Salon from "../components/Salon";

export default function Home() {
  return <>
    <Head>
      <title>La Donna Salón &amp; Spa | Reserva tu cita</title>
      <meta name="referrer" content="no-referrer"/>
      <meta name="description" content="Elige un servicio, tu profesional y la hora de tu cita en La Donna Salón & Spa." />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <meta name="theme-color" content="#060606" />
      <link rel="icon" href="/media/logo.svg" />
      <link rel="preload" as="image" href="/media/portada.webp" />
    </Head>
    <Salon />
  </>;
}
