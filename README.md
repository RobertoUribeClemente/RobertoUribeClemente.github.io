# RobertoUribeClemente.github.io

Página personal de **José Roberto Uribe Clemente**, estudiante de Ciencia de Datos en el ITAM.
Primer proyecto de **Fuentes de Datos (otoño 2026)**.

🔗 **Sitio:** https://robertouribeclemente.github.io

## Qué hay en la página

- **Quién soy:** sobre mí, experiencia, habilidades y cursos/certificaciones.
- **Enlaces** principales y **CV** descargable en español, inglés y francés (`cv/`).
- **Tres idiomas** (ESP · ENG · FRA) que cambian todo el contenido sin recargar.
- Estética de **Twin Peaks**: el encabezado es la sala roja de la Black Lodge.

## Lo que no se ve

Detrás de cada efecto hay un modelo que corre en el navegador, en JavaScript puro y **sin librerías**:

| Archivo | Qué hace |
|---|---|
| `index.html` | Contenido y traducciones. |
| `style.css` | La estética completa. |
| `telon.js` | El telón: simulación física de resortes amortiguados acoplados (laplaciano discreto, como la ecuación de onda) que responde al mouse y a una brisa. |
| `detonacion.js` | El menú del CV, homenaje a *Gotta Light?* (Parte 8): cuenta regresiva con síntesis de voz, música generada en tiempo real con Web Audio y partículas en canvas que forman el texto del menú. |
| `secretos.js` | Easter eggs. No digo cuáles; hay que buscarlos 🦉. |

Respeta `prefers-reduced-motion`: si el sistema pide reducir movimiento, se salta las animaciones.

## Correr en local

No necesita instalación ni compilación:

```bash
python3 -m http.server 8000
# abre http://localhost:8000
```

---

*“The owls are not what they seem.”*
