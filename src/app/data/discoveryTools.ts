import { discoveryPath, GUIDE_PATH, RADAR_PATH } from "../utils/discoveryRoutes";

export const discoveryTools = [
  {
    to: RADAR_PATH + "&tool=palabras",
    image: "/discovery-tools/palabras.webp",
    name: "En tus palabras",
    description: "Describe lo que se te antoja jugar.",
  },
  {
    to: discoveryPath("similar"),
    image: "/discovery-tools/similares.webp",
    name: "Si te gustó…",
    description: "Encuentra otro juego como tu favorito.",
  },
  {
    to: discoveryPath("mix"),
    image: "/discovery-tools/mezcladora.webp",
    name: "La Mezcladora",
    description: "Combina las mecánicas de dos o tres juegos.",
  },
  {
    to: GUIDE_PATH,
    image: "/discovery-tools/brujula.webp",
    name: "Partida a la medida",
    description: "Guiamos tu búsqueda a través de algunas preguntas.",
  },
];
