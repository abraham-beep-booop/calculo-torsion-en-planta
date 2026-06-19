# Calculadora de torsión en planta

Primera versión de una aplicación local para comprobar el ejercicio **Ejemplo Torsión.pdf** mediante un modelo de diafragma rígido de un piso.

## Uso

Abra `index.html` en un navegador. La aplicación carga automáticamente el ejemplo del PDF con `a = 1 m`, `H = 30 tf`, `h = 2,5 m` y `K = 2100 tf/m`.

- Los muros horizontales resisten en X y los verticales en Y.
- Cada muro tiene rigidez `Ki = multiplicador × K`.
- El centro de masas puede ingresarse numéricamente o arrastrarse en la planta.
- Para dibujar un muro, pulse **Dibujar muro** y marque sus dos extremos.
- La rigidez mínima considera el límite del CM y el desplazamiento relativo de los vértices respecto del CM.

## Comprobación incluida

Con Node.js disponible:

```powershell
node test-calc.js
```

El ensayo comprueba el centro de rigidez, momento, giro, fuerzas de los cuatro muros, desplazamientos y `K mínima = 2100 tf/m`.

## Publicación

El flujo `.github/workflows/pages.yml` publica automáticamente el sitio en GitHub Pages cada vez que se envían cambios a la rama `main`.
