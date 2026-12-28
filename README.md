<p align="center"><img src="docs/portada.webp" alt="Entreno: el tablero en la computadora y la sesión de hoy en el celular" width="100%"></p>

<p align="center">
<img src="https://img.shields.io/badge/Python-3.10%2B-ff9e80?labelColor=14101d" alt="Python 3.10 o más nuevo">
<img src="https://img.shields.io/badge/dependencias-ninguna-ff9e80?labelColor=14101d" alt="Sin dependencias">
<img src="https://img.shields.io/badge/tus_datos-en_tu_PC-ff9e80?labelColor=14101d" alt="Tus datos en tu PC">
</p>

# Entreno

Dominadas, fondos, correr y gym con pocos toques en el celular, y tu progreso completo en la computadora. Todo queda en tu propia PC.

Las imágenes son de un corredor inventado.

## En el celular

<p align="center"><img src="docs/celular.webp" alt="Tres pantallas de celular: lo que toca hoy, el mapa del plan y el progreso" width="860"></p>

- **Un toque por serie.** La app sabe qué toca hoy, cuenta el descanso y sigue sin conexión.
- **Cuenta por ti.** Apoya el celular a 2 o 3 metros: la cámara cuenta dominadas y fondos, también de espaldas, y te lo dice en voz alta. El video no se guarda ni sale del celular.
- **Señas entre series.** Tiempo fuera suma un minuto de descanso; amor y paz termina.
- **Carreras con GPS.** Tu ruta sobre el mapa, pintada de lento a rápido.
- **Un plan que te espera.** Si faltas una semana, las etapas se corren; si paras más, vuelve suave.

## En la computadora

<p align="center"><img src="docs/tablero.webp" alt="El tablero: metas con su fecha estimada, el año día por día, el mapa de rutas y lo que viene" width="860"></p>

- **Hacia tus metas:** tu mejor marca y cuándo llegarías si cumples el plan.
- **Tu año:** cada día entrenado y lo que toca las próximas semanas.
- **Por dónde entrenas:** todas tus rutas y lugares en un solo mapa.
- **Tu cuerpo:** pasos, sueño, calorías y pulso de tu reloj, con todo su historial.

## Instalarla

Hecha y probada en Linux, con Python 3.10 o más nuevo.

```bash
git clone https://github.com/giankuway-ai/entreno.git
cd entreno
python3 servidor.py
```

Abre http://localhost:8772. Sale con un plan de ejemplo; para poner el tuyo:

```bash
cp plan-ejemplo.json ~/.local/share/entreno/plan.json
```

Cambia ahí tus metas, ejercicios y días. Si usas Claude Code, ábrelo en esta carpeta y cuéntale tu rutina.

### En el celular
La cámara, el GPS y el uso sin conexión necesitan HTTPS. Con [Tailscale](https://tailscale.com/download) en los dos equipos y la misma cuenta:

1. En la PC: `tailscale serve --bg 8772`. Te da una dirección que termina en `.ts.net`.
2. Escríbela en `~/.config/entreno/config.json`, sin `https://`, y vuelve a prender la app: `{"direccion": "mi-pc.ejemplo.ts.net"}`.
3. Ábrela en Chrome y elige «Agregar a la pantalla principal».

### Lo opcional
Todo va en el mismo `config.json`:

| Clave | Para qué |
|---|---|
| `notas` | Una carpeta de tu bóveda de Obsidian, como `~/Obsidian/Entreno`: recibe una nota y una copia diaria |
| `calles` | Dibuja las calles bajo tus rutas. La dirección está en [detalles](docs/detalles.md) |
| `puerto` | Si el 8772 está ocupado |

El reloj entra por Health Connect (Android). Cómo se conecta y cómo se arma un plan: [detalles](docs/detalles.md).

## Qué sale de tu PC
- **Nada por defecto.** No hay cuenta, anuncios ni estadísticas.
- **Con `calles`:** se le piden a OpenStreetMap los cuadros del mapa que miras. Ve la zona, no tu ruta.
- **Con `notas`:** tus sesiones, rutas y plan van a tu bóveda. Si la sincronizas con otro servicio, llegan ahí. Lo que mide el reloj no va.
- **El GPS** lo calcula tu celular, como en cualquier app.

Tus datos están en `~/.local/share/entreno`, sin cifrar, protegidos por tu usuario de la PC.

## De otros
- [MediaPipe](https://github.com/google-ai-edge/mediapipe) y sus modelos, de Google: Apache 2.0 ([licencia](web/cam-licencia.txt)).
- Letra [Onest](https://github.com/googlefonts/onest): SIL OFL 1.1 ([licencia](web/onest-licencia.txt)).
- Calles: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Los puntos de manos de las pruebas salen de fotos de [HaGRIDv2](https://github.com/hukenovs/hagrid) (Kapitanov y otros).
