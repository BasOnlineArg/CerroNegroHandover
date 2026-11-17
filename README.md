# Handover — Pase de Turno

Gestión de **pases de novedades de turno** para operación minera (Cerro Negro). Centraliza las tareas y novedades de cada equipo de trabajo al cerrar/abrir turno.

## Qué hace

- **Por equipo** (Operaciones, Ingeniería, Mantenimiento, Control de Calidad, Logística, Soporte): identificación del turno (responsable, fecha), tareas/acciones y novedades.
- **Importación desde Excel** de tareas y novedades, además de carga manual.
- **Métricas globales** — pases generados, tareas registradas/pendientes/cerradas, distribución por equipo y detalle por responsable.
- **Asistencia con IA** para resumir y ordenar lo del turno.

## Stack

- **React** + Vite + TypeScript
- **Appwrite** (backend); también corre en modo sin base de datos
- **@google/genai** (IA); `xlsx` para importar/exportar

## Correr local

```bash
npm install
npm run dev
```

**Deploy:** [cerro-negro-handover-plum.vercel.app](https://cerro-negro-handover-plum.vercel.app)
