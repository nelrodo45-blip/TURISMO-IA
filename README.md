# TURISMO IA — primera interfaz curricular corregida

Proyecto inicial para la Escuela N.º 4-100 «Villa 25 de Mayo».

## Corrección curricular
Los selectores muestran los espacios de Formación General y Formación Específica según la tabla «Estructura Curricular del Bachiller en Turismo», DCP Mendoza, página impresa 30.

- 1.º y 2.º: Formación General del Ciclo Básico.
- 3.º, 4.º y 5.º: Formación General y Formación Específica de la orientación.

Los nombres y la distribución por año se transcriben de esa tabla. La aplicación no debe presentar las materias de los años 1.º y 2.º como espacios de la orientación específica.

## Probar
Abrir `index.html` en un navegador. Elegir el año y desplegar «Espacio curricular»: las materias aparecen agrupadas por campo de formación.

## Publicar en GitHub Pages
1. Crear un repositorio `TURISMO-IA`.
2. Subir el contenido de esta carpeta a la rama `main`.
3. Ir a Settings → Pages.
4. En Build and deployment elegir Deploy from a branch.
5. Seleccionar `main` y `/ (root)`, guardar.

## Estado y próximos pasos
Esta entrega es una interfaz navegable, todavía sin IA conectada. No incluye autenticación segura, backend, base de datos ni recuperación documental (RAG). La clave de OpenAI nunca debe incluirse en el frontend ni en el repositorio: debe almacenarse como secreto del backend.

La tabla curricular corresponde al DCP compartido. Antes de usar la aplicación como registro institucional definitivo, conviene cotejarla con la estructura y adecuaciones actualmente implementadas por la escuela.

## Arquitectura prevista
- GitHub Pages: interfaz pública.
- Cloudflare Worker u otro backend: API segura.
- OpenAI API: generación de respuestas.
- Biblioteca documental/RAG: DCP, programas y materiales institucionales.
- Base de datos: usuarios, roles y registros mínimos, con resguardo de datos de estudiantes.


## Contenidos y aprendizajes
La aplicación incorpora una biblioteca inicial de síntesis curriculares por espacio y año en `contenidos/curricula.json`. Los resúmenes condensan ejes y aprendizajes del DCP provincial y deben leerse como síntesis de orientación, no como transcripción exhaustiva de todos los indicadores. El PDF completo sigue siendo la fuente de referencia. Se recomienda cotejar con programas y acuerdos institucionales vigentes.

## Encabezado
Se agregó el crédito solicitado: «Diseño y Programación · Profesor en Ciencias de la Computación: Nelson Garro · contacto: nelrodo45@gmail.com».
