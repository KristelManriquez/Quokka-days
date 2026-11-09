// Configuración de Supabase.
// Copia estos dos valores desde Supabase → Project Settings → API.
// La "anon public key" está pensada para ir en el navegador: la seguridad la dan
// las políticas Row Level Security de supabase/schema.sql.
// Si los dejas vacíos, la app funciona en "modo demo" guardando los datos solo en este navegador.
window.APP_CONFIG = {
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: ""
};
