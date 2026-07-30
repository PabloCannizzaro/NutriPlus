# Cálculos nutricionales y cumplimiento

## Recomendación inicial

El backend exige fecha de nacimiento, sexo biológico, altura y peso únicamente para esta estimación. Calcula edad y metabolismo basal mediante Mifflin–St Jeor:

```text
BMR = 10 × peso(kg) + 6.25 × altura(cm) − 5 × edad + constante
constante: +5 masculino, −161 femenino
```

El mantenimiento aplica un factor de actividad entre 1.2 y 1.9, más ajustes acotados por frecuencia/duración de ejercicio y entrenamiento de fuerza.

| Objetivo | Déficit propuesto |
|---|---:|
| Definición | 18 % |
| Mantener peso | 0 % |
| Bajar gradualmente | 10 % |

Hay pisos iniciales de 1500 kcal para masculino y 1200 kcal para femenino. La proteína usa 1.6–2.0 g/kg según objetivo/fuerza; grasa usa el mayor entre 0.7 g/kg y 25 % de energía. Los carbohidratos completan la energía disponible.

El resultado incluye mantenimiento, déficit y cambio semanal estimado (`déficit × 7 / 7700`). Es una orientación, no un diagnóstico.

## Historial

Cada cambio:

1. cierra el objetivo histórico anterior;
2. crea una fila nueva con vigencia desde la fecha local actual;
3. actualiza el objetivo vigente;
4. crea/actualiza sólo el `daily_target` actual.

Los resúmenes pasados conservan su meta efectiva.

## Cumplimiento

Las reglas iniciales se cargan en `compliance_rules` y pueden variar por objetivo:

- rango calórico aproximado 88–110 %;
- proteína mínima 85–90 %;
- al menos una comida;
- piso adicional contra consumos extremos, 65–70 %.

Un día actual permanece `pending`. El cierre por zona horaria produce:

- `completed`: cumple calorías y proteína;
- `incomplete`: tiene registros pero no cumple;
- `no_records`: no tiene comidas.

No se premian déficits extremos. Las reglas se pueden ajustar mediante una migración/control administrativo sin cambiar código.

## Rachas

La mejor racha es la secuencia histórica más larga de días consecutivos completos. La racha actual sólo cuenta hacia atrás desde ayer en la zona horaria del usuario; una racha antigua no vuelve a considerarse actual aunque falten filas intermedias.
