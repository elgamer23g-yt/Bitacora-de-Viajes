# Bitácora de viajes

Página para que los conductores registren sus viajes. Se puede sacar una foto a la guía de despacho y los datos se rellenan solos (Gemini). Funciona gratis con **GitHub Pages** (la página) y **Firebase** (login, base de datos y lectura de guías).

Módulos: Resumen (totales, gráfico por mes, informe PDF), Nuevo viaje (con lectura de guía), Mis viajes (con cobro de fletes), Gastos, Todos los viajes y Personas.

Roles:
- **Administrador** (tú): ve todos los viajes, agrega personas, importa viajes.
- **Contador**: ve todos los viajes y descarga CSV/PDF. No modifica nada.
- **Conductor**: registra sus viajes y ve solo los suyos.

## Puesta en marcha (se puede hacer desde el teléfono)

### 1. Crear el proyecto en Firebase
1. Entra a **console.firebase.google.com** con tu cuenta de Google y toca **Crear un proyecto** (puedes desactivar Google Analytics).
2. **Authentication** > **Comenzar** > **Correo electrónico/contraseña** > activar > Guardar.
3. En Authentication > **Configuración** > **Dominios autorizados** > **Agregar dominio**: `elgamer23g-yt.github.io`
4. **Firestore Database** > **Crear base de datos** > modo **producción** > región `southamerica-east1` (São Paulo).
5. En Firestore > **Reglas**: borra lo que hay y pega el contenido de `firestore.rules` (en este repositorio). **Cambia `tu-correo@gmail.com` por tu correo** y toca **Publicar**.
6. **AI Logic** (en el menú Compilación) > **Comenzar** > elige **Gemini Developer API** > habilitar. Es lo que lee las guías.

### 2. Conectar la página con Firebase
1. Engranaje > **Configuración del proyecto** > **Tus apps** > icono web `</>` > registra la app (sin hosting).
2. Copia los valores de `firebaseConfig`.
3. En GitHub, abre el archivo `config.js` > lápiz de editar > pega los valores y escribe tu correo en `ADMIN_EMAIL` (el mismo de las reglas) > **Commit changes**.

### 3. Publicar con GitHub Pages
1. En el repositorio: **Settings** > **Pages** > **Deploy from a branch** > rama `main`, carpeta `/ (root)` > **Save**.
2. Espera 1 o 2 minutos. La dirección será `https://elgamer23g-yt.github.io/Bitacora-de-Viajes/`.

### 4. Primer ingreso
1. Abre la dirección, toca **Crear cuenta** con tu correo de administrador y confirma el mensaje que llega al correo.
2. Entra y ve a la pestaña **Personas**: agrega el correo del contador y de cada conductor, con su rol.
3. Cada persona abre la misma dirección, toca **Crear cuenta** con ese mismo correo, confirma su correo y entra.
4. Para traer los viajes antiguos: **Personas** > **Importar viajes** > elige `viajes-para-importar.json`.

## Notas
- Las llaves de `config.js` son públicas por diseño. Lo que protege los datos son el login confirmado por correo y las reglas de Firestore.
- Las fotos de las guías se guardan comprimidas en Firestore (sin usar Storage, que puede pedir tarjeta).
- En el nivel gratuito de Gemini, Google puede usar las imágenes para mejorar sus productos. Las guías traen datos de terceros: ten eso en cuenta.
- Si el nivel gratuito se agota, la lectura de guías deja de funcionar y se puede escribir a mano.

## Permisos y solicitudes
Quien crea cuenta y confirma su correo aparece en Personas > Solicitudes. El administrador aprueba y ajusta permisos. Al actualizar, publica de nuevo firestore.rules en Firebase (con tu correo de administrador).
