import{createClient}from"@supabase/supabase-js";
const SUPABASE_URL="https://hizmowdizarryobqdmya.supabase.co";
const SUPABASE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhpem1vd2RpemFycnlvYnFkbXlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4MTA3NzIsImV4cCI6MjA5MzM4Njc3Mn0.avGU7Jp4GKvagEUqORnKhnSFEP-c8KrIIo4_i3cpZMU";
export const TABLE_NAME="periods";
export const BUCKET="monthly-files";
export const supabase=createClient(SUPABASE_URL,SUPABASE_KEY);
