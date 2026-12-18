# International Languages Center — sitio y portal

Node 22 + Express + SQLite. Sitio público (galería, horarios, planes, cotizador) y portal con registro por código, descarga de guías PDF con marca de agua y envío de tareas.

## Probar en local
    npm install
    npm test
    DATA_DIR=./data npm run create-teacher -- "Nombre Docente" correo@dominio.com   # imprime clave temporal
    DATA_DIR=./data npm start     # http://localhost:3000

## Publicar en un VPS (Ubuntu)
1. Instala Node 22, copia el proyecto, `npm ci --omit=dev`.
2. Variables: ver `.env.example` (NODE_ENV=production activa cookies Secure, HSTS y confianza en el proxy).
3. Ejecuta con systemd (`node server.js`, usuario sin privilegios). Escucha solo en 127.0.0.1.
4. Pon Caddy delante para HTTPS automático:
       tudominio.com { reverse_proxy 127.0.0.1:3000 }
5. Crea la cuenta docente con `create-teacher` y cambia la clave temporal al ingresar.
6. Respaldo diario externo de `DATA_DIR` (ilc.sqlite + uploads/). Prueba restaurar una vez.
7. Firewall: solo puertos 22, 80 y 443.

## Seguridad incluida
Contraseñas con scrypt y sal; sesiones en cookie HttpOnly (se guarda solo el hash); bloqueo tras 5 intentos; CSRF; límite de peticiones; CSP estricta; validación de archivos por firma; consentimiento con versión y fecha; borrado de cuenta; PDFs con marca de agua y registro de descargas.

## Pendiente antes de publicar
- Completar `public/privacidad.html` (razón social, NIT, correo, dirección, país del servidor) y revisarla con un abogado.
- Reemplazar datos de ejemplo del sitio (teléfono, correo, planes, cuentas de pago, aprobación legal, años).
- Las claves de la clase y el Dockerfile no se incluyen/probaron; no hay recuperación de clave por correo (la restablece el docente).
