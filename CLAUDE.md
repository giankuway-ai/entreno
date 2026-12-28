# Entreno
Space para la app de ejercicio: entrenar con pocos toques y ver el progreso. Qué es cada archivo y cómo probar: `docs/detalles.md`.
- gtd solo recibe fecha, hora, minutos y un detalle corto de lo hecho, y lo que toca los próximos 28 días (ejercicio, series o tipo de carrera). Los pendientes van en gtd, no aquí.
- Reloj → Mi Fitness → Health Connect → Life Dashboard → `/api/salud`. `~/.local/share/entreno/aviso.json` dice cuándo llegó el último aviso y qué clase de datos traía.
- Las calorías del reloj son aproximadas: sirven como tendencia, no como meta.
- La rutina real, las sesiones y los datos de salud viven en `~/.local/share/entreno`: no van al repo ni a servicios externos (tampoco las rutas del GPS; a OpenStreetMap solo se le piden los cuadros del mapa que se miran). No mostrar ni copiar `secreto`.
- Pocas vistas, pocos botones, textos cortos.
- Publicar: pruebas en verde → commit → `systemctl --user restart entreno`. En el celular, la versión nueva sale al abrir la app por segunda vez.
- Obsidian recibe sesiones y plan, nunca los datos de salud. La nota se genera sola: no editarla.
- El repo de GitHub no lleva el historial de esta carpeta (`main`): tiene su propia rama, `github`. Antes de subir, revisa que no vaya nada real: metas, días, horas, lugares ni nombres. Las imágenes salen de `pruebas/inventado.py`.
