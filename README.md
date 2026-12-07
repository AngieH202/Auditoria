# Auditoría TI

Aplicación local para documentar una auditoría de TI: evaluar controles por dominio, registrar evidencia, priorizar hallazgos por riesgo y generar una propuesta de mejora.

## Iniciar

Requiere Node.js 18 o posterior. Desde la carpeta del proyecto:

```bash
npm start
```

Abra <http://127.0.0.1:3000>. Para cambiar el puerto, defina la variable de entorno `PORT`.

## Funciones

- Evaluación de controles con filtros por dominio y estado.
- Controles propios y hallazgos manuales.
- Matriz de riesgo, responsables y plazos sugeridos.
- Informe actualizable y copiable.
- Guardado automático en el backend y respaldo JSON para exportar o importar.
- El avance también se conserva en el navegador cuando el servidor no está disponible; use **Reintentar conexión** para sincronizarlo.

El backend guarda la evaluación activa en `data/evaluation.json`. Ese archivo no se incluye en Git. El servidor escucha únicamente en `127.0.0.1`.

## Pruebas

```bash
npm test
```