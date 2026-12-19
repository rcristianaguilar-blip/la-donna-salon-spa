// Duraciones e intervalos en minutos. Las pausas son ejemplos editables.
export const hours = {
  open: 8 * 60,
  close: 22 * 60,
  interval: 30,
  zone: "America/Lima",
};

export interface Service {
  id: string;
  name: string;
  duration: number;
  detail: string;
  price?: number | null;
  active?: boolean;
  photo?: string;
}

export const services: Service[] = [
  {
    id: "corte",
    name: "Corte de cabello",
    duration: 45,
    detail: "Corte personalizado y acabado",
  },
  {
    id: "peinado",
    name: "Peinado",
    duration: 45,
    detail: "Ondas, trenzas o recogido",
  },
  {
    id: "alisado",
    name: "Alisado",
    duration: 120,
    detail: "Alisado y control del frizz",
  },
  {
    id: "color",
    name: "Coloración",
    duration: 120,
    detail: "Color completo o retoque de raíz",
  },
  {
    id: "manicure",
    name: "Manicure",
    duration: 45,
    detail: "Cuidado de manos y esmaltado",
  },
  {
    id: "pedicure",
    name: "Pedicure",
    duration: 60,
    detail: "Cuidado de pies y esmaltado",
  },
  {
    id: "tratamiento",
    name: "Tratamiento capilar",
    duration: 60,
    detail: "Hidratación y nutrición profunda",
  },
];

export interface Professional {
  id: string;
  name: string;
  specialty: string;
  active?: boolean;
  photo?: string;
  blocked?: [number, number][];
}

export const professionals: Professional[] = [
  {
    id: "p1",
    name: "Profesional 1",
    specialty: "Cortes y peinados",
    blocked: [
      [600, 645],
      [780, 840],
      [1020, 1065],
    ],
  },
  {
    id: "p2",
    name: "Profesional 2",
    specialty: "Coloración y alisados",
    blocked: [
      [540, 600],
      [840, 900],
      [1110, 1170],
    ],
  },
  {
    id: "p3",
    name: "Profesional 3",
    specialty: "Manicure y pedicure",
    blocked: [
      [660, 720],
      [870, 930],
      [1140, 1185],
    ],
  },
  {
    id: "p4",
    name: "Profesional 4",
    specialty: "Tratamientos capilares",
    blocked: [
      [570, 615],
      [750, 810],
      [990, 1050],
    ],
  },
];

declare global {
  interface Window {
    __pictures?: Record<string, string>;
  }
}
// El HTML portátil incorpora los mismos recursos que Next sirve desde public.
export function media(file: string) {
  const src = "/media/" + file;
  return (typeof window !== "undefined" && window.__pictures?.[src]) || src;
}
export const photo = (id: string) =>
  /^https:\/\//.test(id) ? id : media(id + ".webp");
