/**
 * Sistema de Gestión de Equipos y Funcionarios
 * Conexión a Supabase para registro y gestión de datos
 * 
 * Estructura escalable para futuros módulos:
 * - Módulo de Funcionarios
 * - Módulo de Equipos
 * - Dashboard con estadísticas
 * - Reportes por área
 * - Sistema de usuarios (login)
 */

// ============================================
// CONFIGURACIÓN DE SUPABASE
// ============================================
const SUPABASE_URL = "https://rmkgdlprzsfktueueaqp.supabase.co";
// ⚠️ IMPORTANTE: Reemplaza esto con tu "anon public" key desde:
// Supabase Dashboard → Project Settings → API → Project API keys → anon public
// Debe tener formato JWT: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJta2dkbHByenNma3R1ZXVlYXFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NjUwODksImV4cCI6MjA5MTI0MTA4OX0.vzMwWZf1aMsWzitbviVkiB6rsWk5-dzSU9MBFquCLoA";

// --- Diagnóstico de inicialización ---
console.log("🔧 Iniciando Supabase...");
console.log("URL:", SUPABASE_URL);
console.log("window.supabase disponible:", typeof window.supabase !== 'undefined');

if (typeof window.supabase === 'undefined') {
    console.error("❌ ERROR: window.supabase no está definido. Verifica que el CDN de Supabase cargó correctamente.");
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
console.log("✅ Cliente Supabase creado:", db);
// ============================================
// ESTADO GLOBAL
// ============================================
const AppState = {
    registros: [],
    registroEliminar: null,
    registroEditar: null,
    modalEditar: null,
    modalEliminar: null
};

// ============================================
// UTILIDADES
// ============================================

/**
 * Muestra una alerta en la interfaz
 * @param {string} mensaje - Mensaje a mostrar
 * @param {string} tipo - Tipo de alerta: success, danger, warning, info
 */
function mostrarAlerta(mensaje, tipo = 'success') {
    const alertContainer = document.getElementById('alertContainer');
    const iconos = {
        success: 'bi-check-circle-fill',
        danger: 'bi-x-circle-fill',
        warning: 'bi-exclamation-triangle-fill',
        info: 'bi-info-circle-fill'
    };
    
    const alertHTML = `
        <div class="alert alert-${tipo} alert-dismissible fade show shadow-sm" role="alert">
            <i class="bi ${iconos[tipo]} me-2"></i>
            ${mensaje}
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    `;
    
    alertContainer.innerHTML = alertHTML;
    
    // Auto-cerrar después de 5 segundos
    setTimeout(() => {
        const alert = alertContainer.querySelector('.alert');
        if (alert) {
            const bsAlert = new bootstrap.Alert(alert);
            bsAlert.close();
        }
    }, 5000);
}

/**
 * Valida el formato de una dirección IP
 * @param {string} ip - Dirección IP a validar
 * @returns {boolean}
 */
function validarIP(ip) {
    const regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    return regex.test(ip);
}

/**
 * Valida el formato de una dirección MAC
 * @param {string} mac - Dirección MAC a validar
 * @returns {boolean}
 */
function validarMAC(mac) {
    const regex = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;
    return regex.test(mac);
}

/**
 * Normaliza la dirección MAC a formato estándar
 * @param {string} mac - Dirección MAC
 * @returns {string}
 */
function normalizarMAC(mac) {
    return mac.toUpperCase().replace(/-/g, ':');
}

/**
 * Formatea la fecha para mostrar
 * @param {string} fechaString - Fecha ISO
 * @returns {string}
 */
function formatearFecha(fechaString) {
    if (!fechaString) return '-';
    const fecha = new Date(fechaString);
    return fecha.toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// ============================================
// OPERACIONES CRUD CON SUPABASE
// ============================================

/**
 * Carga todos los registros desde Supabase
 */
async function cargarRegistros() {
    try {
        mostrarCargando(true);
        console.log("📋 Cargando registros desde Supabase...");
        
        const { data, error } = await db
            .from('registros')
            .select('*')
            .order('created_at', { ascending: false });
        
        console.log("Respuesta cargar:", { data, error });
        if (error) throw error;
        
        AppState.registros = data || [];
        renderizarTabla(AppState.registros);
        actualizarEstadisticas();
        
    } catch (error) {
        console.error('Error al cargar registros:', error);
        mostrarAlerta('Error al cargar los registros: ' + error.message, 'danger');
    } finally {
        mostrarCargando(false);
    }
}

/**
 * Guarda un nuevo registro en Supabase
 * @param {Object} datos - Datos del registro
 */
async function guardarRegistro(datos) {
    try {
        console.log("💾 Intentando guardar registro:", datos);
        
        // Verificar si la MAC ya existe
        const macNormalizada = normalizarMAC(datos.mac);
        const macExistente = AppState.registros.find(r => 
            normalizarMAC(r.mac) === macNormalizada
        );
        
        if (macExistente) {
            mostrarAlerta('La dirección MAC ya está registrada', 'warning');
            return false;
        }
        
        const { data, error } = await db
            .from('registros')
            .insert([{
                cajetin: datos.cajetin.trim(),
                ip: datos.ip.trim(),
                mac: macNormalizada,
                nombre: datos.nombre.trim(),
                apellido: datos.apellido.trim(),
                cargo: datos.cargo.trim()
            }])
            .select();
        
        console.log("Respuesta insert:", { data, error });
        if (error) {
            if (error.code === '23505') {
                mostrarAlerta('La dirección MAC ya está registrada', 'warning');
                return false;
            }
            throw error;
        }
        
        mostrarAlerta('Registro guardado correctamente', 'success');
        await cargarRegistros();
        return true;
        
    } catch (error) {
        console.error('Error al guardar:', error);
        mostrarAlerta('Error al guardar el registro: ' + error.message, 'danger');
        return false;
    }
}

/**
 * Actualiza un registro existente
 * @param {string} id - ID del registro
 * @param {Object} datos - Nuevos datos
 */
async function actualizarRegistro(id, datos) {
    try {
        const macNormalizada = normalizarMAC(datos.mac);
        
        // Verificar si la MAC ya existe en otro registro
        const macExistente = AppState.registros.find(r => 
            normalizarMAC(r.mac) === macNormalizada && r.id !== id
        );
        
        if (macExistente) {
            mostrarAlerta('La dirección MAC ya está registrada en otro equipo', 'warning');
            return false;
        }
        
        const { error } = await db
            .from('registros')
            .update({
                cajetin: datos.cajetin.trim(),
                ip: datos.ip.trim(),
                mac: macNormalizada,
                nombre: datos.nombre.trim(),
                apellido: datos.apellido.trim(),
                cargo: datos.cargo.trim()
            })
            .eq('id', id);
        
        if (error) {
            if (error.code === '23505') {
                mostrarAlerta('La dirección MAC ya está registrada', 'warning');
                return false;
            }
            throw error;
        }
        
        mostrarAlerta('Registro actualizado correctamente', 'success');
        await cargarRegistros();
        return true;
        
    } catch (error) {
        console.error('Error al actualizar:', error);
        mostrarAlerta('Error al actualizar el registro: ' + error.message, 'danger');
        return false;
    }
}

/**
 * Elimina un registro de Supabase
 * @param {string} id - ID del registro a eliminar
 */
async function eliminarRegistro(id) {
    try {
        const { error } = await db
            .from('registros')
            .delete()
            .eq('id', id);
        
        if (error) throw error;
        
        mostrarAlerta('Registro eliminado correctamente', 'success');
        await cargarRegistros();
        return true;
        
    } catch (error) {
        console.error('Error al eliminar:', error);
        mostrarAlerta('Error al eliminar el registro: ' + error.message, 'danger');
        return false;
    }
}

// ============================================
// RENDERIZADO DE LA INTERFAZ
// ============================================

/**
 * Muestra u oculta el indicador de carga
 * @param {boolean} mostrar 
 */
function mostrarCargando(mostrar) {
    const btnGuardar = document.getElementById('btnGuardar');
    if (!btnGuardar) return;
    if (mostrar) {
        btnGuardar.disabled = true;
        btnGuardar.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
    } else {
        btnGuardar.disabled = false;
        btnGuardar.innerHTML = '<i class="bi bi-save me-2"></i>Guardar Registro';
    }
}

/**
 * Renderiza la tabla con los registros
 * @param {Array} registros - Lista de registros a mostrar
 */
function renderizarTabla(registros) {
    const tbody = document.getElementById('tbodyRegistros');
    
    if (registros.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-muted py-4">
                    <i class="bi bi-inbox fs-1 d-block mb-2"></i>
                    No hay registros guardados
                </td>
            </tr>
        `;
        return;
    }
    
    tbody.innerHTML = registros.map(reg => `
        <tr>
            <td><span class="badge bg-secondary">${escapeHtml(reg.cajetin)}</span></td>
            <td><code>${escapeHtml(reg.ip)}</code></td>
            <td><code class="text-primary">${escapeHtml(reg.mac)}</code></td>
            <td>${escapeHtml(reg.nombre)}</td>
            <td>${escapeHtml(reg.apellido)}</td>
            <td><span class="badge bg-info text-dark">${escapeHtml(reg.cargo)}</span></td>
            <td class="text-center">
                <button class="btn btn-sm btn-outline-primary me-1" onclick="abrirModalEditar('${reg.id}')" title="Editar">
                    <i class="bi bi-pencil"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger" onclick="abrirModalEliminar('${reg.id}')" title="Eliminar">
                    <i class="bi bi-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

/**
 * Escapa caracteres HTML para prevenir XSS
 * @param {string} text 
 * @returns {string}
 */
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Actualiza las estadísticas mostradas
 */
function actualizarEstadisticas() {
    const totalRegistros = AppState.registros.length;
    const cajetinesUnicos = new Set(AppState.registros.map(r => r.cajetin)).size;
    
    document.getElementById('totalRegistros').textContent = totalRegistros;
    document.getElementById('totalCajetines').textContent = cajetinesUnicos;
}

// ============================================
// MODALES
// ============================================

/**
 * Abre el modal de edición con los datos del registro
 * @param {string} id - ID del registro
 */
function abrirModalEditar(id) {
    const registro = AppState.registros.find(r => r.id === id);
    if (!registro) return;
    
    AppState.registroEditar = registro;
    
    document.getElementById('editId').value = registro.id;
    document.getElementById('editCajetin').value = registro.cajetin;
    document.getElementById('editIp').value = registro.ip;
    document.getElementById('editMac').value = registro.mac;
    document.getElementById('editNombre').value = registro.nombre;
    document.getElementById('editApellido').value = registro.apellido;
    document.getElementById('editCargo').value = registro.cargo;
    
    AppState.modalEditar.show();
}

/**
 * Abre el modal de confirmación para eliminar
 * @param {string} id - ID del registro
 */
function abrirModalEliminar(id) {
    AppState.registroEliminar = id;
    AppState.modalEliminar.show();
}

// ============================================
// EXPORTACIONES
// ============================================

/**
 * Exporta los registros a Excel usando SheetJS
 */
function exportarExcel() {
    try {
        if (AppState.registros.length === 0) {
            mostrarAlerta('No hay registros para exportar', 'warning');
            return;
        }
        
        // Preparar datos para Excel
        const datos = AppState.registros.map(r => ({
            'Cajetín': r.cajetin,
            'Dirección IP': r.ip,
            'Dirección MAC': r.mac,
            'Nombre': r.nombre,
            'Apellido': r.apellido,
            'Cargo': r.cargo,
            'Fecha de Registro': formatearFecha(r.created_at)
        }));
        
        // Crear libro y hoja
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(datos);
        
        // Ajustar anchos de columna
        const colWidths = [
            { wch: 12 },  // Cajetín
            { wch: 15 },  // IP
            { wch: 18 },  // MAC
            { wch: 20 },  // Nombre
            { wch: 20 },  // Apellido
            { wch: 25 },  // Cargo
            { wch: 20 }   // Fecha
        ];
        ws['!cols'] = colWidths;
        
        // Agregar hoja al libro
        XLSX.utils.book_append_sheet(wb, ws, 'Registros');
        
        // Generar nombre de archivo con fecha
        const fecha = new Date().toISOString().split('T')[0];
        const nombreArchivo = `Registros_Equipos_${fecha}.xlsx`;
        
        // Descargar
        XLSX.writeFile(wb, nombreArchivo);
        
        mostrarAlerta('Archivo Excel descargado correctamente', 'success');
        
    } catch (error) {
        console.error('Error al exportar Excel:', error);
        mostrarAlerta('Error al exportar a Excel: ' + error.message, 'danger');
    }
}

/**
 * Exporta los registros a PDF usando jsPDF
 */
function exportarPDF() {
    try {
        if (AppState.registros.length === 0) {
            mostrarAlerta('No hay registros para exportar', 'warning');
            return;
        }
        
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF('l', 'mm', 'a4'); // Landscape
        
        // Título
        doc.setFontSize(16);
        doc.text('Registro de Equipos y Funcionarios', 14, 20);
        
        // Fecha
        doc.setFontSize(10);
        doc.text(`Generado: ${new Date().toLocaleString('es-ES')}`, 14, 28);
        
        // Preparar datos para la tabla
        const headers = [['Cajetín', 'IP', 'MAC', 'Nombre', 'Apellido', 'Cargo']];
        const data = AppState.registros.map(r => [
            r.cajetin,
            r.ip,
            r.mac,
            r.nombre,
            r.apellido,
            r.cargo
        ]);
        
        // Crear tabla
        doc.autoTable({
            head: headers,
            body: data,
            startY: 35,
            styles: {
                fontSize: 9,
                cellPadding: 2
            },
            headStyles: {
                fillColor: [13, 110, 253], // Bootstrap primary color
                textColor: 255,
                fontStyle: 'bold'
            },
            alternateRowStyles: {
                fillColor: [248, 249, 250]
            },
            columnStyles: {
                0: { cellWidth: 20 },
                1: { cellWidth: 25 },
                2: { cellWidth: 30 },
                3: { cellWidth: 35 },
                4: { cellWidth: 35 },
                5: { cellWidth: 40 }
            }
        });
        
        // Pie de página
        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.text(
                `Página ${i} de ${pageCount}`,
                doc.internal.pageSize.width - 30,
                doc.internal.pageSize.height - 10
            );
        }
        
        // Generar nombre de archivo con fecha
        const fecha = new Date().toISOString().split('T')[0];
        const nombreArchivo = `Registros_Equipos_${fecha}.pdf`;
        
        // Descargar
        doc.save(nombreArchivo);
        
        mostrarAlerta('Archivo PDF descargado correctamente', 'success');
        
    } catch (error) {
        console.error('Error al exportar PDF:', error);
        mostrarAlerta('Error al exportar a PDF: ' + error.message, 'danger');
    }
}

// ============================================
// EVENT LISTENERS
// ============================================

document.addEventListener('DOMContentLoaded', function() {
    // Inicializar modales
    AppState.modalEditar = new bootstrap.Modal(document.getElementById('modalEditar'));
    AppState.modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
    
    // Cargar registros iniciales
    cargarRegistros();
    
    // Formulario de registro
    document.getElementById('registroForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        
        // Validar formulario
        if (!this.checkValidity()) {
            e.stopPropagation();
            this.classList.add('was-validated');
            return;
        }
        
        // Obtener datos
        const datos = {
            cajetin: document.getElementById('cajetin').value,
            ip: document.getElementById('ip').value,
            mac: document.getElementById('mac').value,
            nombre: document.getElementById('nombre').value,
            apellido: document.getElementById('apellido').value,
            cargo: document.getElementById('cargo').value
        };
        
        // Validaciones adicionales
        if (!validarIP(datos.ip)) {
            mostrarAlerta('La dirección IP no tiene un formato válido', 'warning');
            return;
        }
        
        if (!validarMAC(datos.mac)) {
            mostrarAlerta('La dirección MAC no tiene un formato válido', 'warning');
            return;
        }
        
        // Guardar
        const exito = await guardarRegistro(datos);
        
        if (exito) {
            // Limpiar formulario
            this.reset();
            this.classList.remove('was-validated');
        }
    });
    
    // Botón actualizar en modal de edición
    document.getElementById('btnActualizar').addEventListener('click', async function() {
        const form = document.getElementById('formEditar');
        
        if (!form.checkValidity()) {
            form.classList.add('was-validated');
            return;
        }
        
        const id = document.getElementById('editId').value;
        const datos = {
            cajetin: document.getElementById('editCajetin').value,
            ip: document.getElementById('editIp').value,
            mac: document.getElementById('editMac').value,
            nombre: document.getElementById('editNombre').value,
            apellido: document.getElementById('editApellido').value,
            cargo: document.getElementById('editCargo').value
        };
        
        if (!validarIP(datos.ip)) {
            mostrarAlerta('La dirección IP no tiene un formato válido', 'warning');
            return;
        }
        
        if (!validarMAC(datos.mac)) {
            mostrarAlerta('La dirección MAC no tiene un formato válido', 'warning');
            return;
        }
        
        const exito = await actualizarRegistro(id, datos);
        
        if (exito) {
            AppState.modalEditar.hide();
            form.classList.remove('was-validated');
        }
    });
    
    // Botón confirmar eliminar
    document.getElementById('btnConfirmarEliminar').addEventListener('click', async function() {
        if (AppState.registroEliminar) {
            await eliminarRegistro(AppState.registroEliminar);
            AppState.registroEliminar = null;
            AppState.modalEliminar.hide();
        }
    });
    
    // Botones de exportación
    document.getElementById('btnExportarExcel').addEventListener('click', exportarExcel);
    document.getElementById('btnExportarPDF').addEventListener('click', exportarPDF);
    
    // Buscador
    document.getElementById('buscador').addEventListener('input', function() {
        const termino = this.value.toLowerCase().trim();
        
        if (termino === '') {
            renderizarTabla(AppState.registros);
            return;
        }
        
        const filtrados = AppState.registros.filter(r => 
            r.cajetin.toLowerCase().includes(termino) ||
            r.ip.toLowerCase().includes(termino) ||
            r.mac.toLowerCase().includes(termino) ||
            r.nombre.toLowerCase().includes(termino) ||
            r.apellido.toLowerCase().includes(termino) ||
            r.cargo.toLowerCase().includes(termino)
        );
        
        renderizarTabla(filtrados);
    });
    
    // Auto-mayúsculas en campos MAC
    document.getElementById('mac').addEventListener('input', function() {
        this.value = this.value.toUpperCase();
    });
    document.getElementById('editMac').addEventListener('input', function() {
        this.value = this.value.toUpperCase();
    });
});

// ============================================
// FUNCIONES GLOBALES (para onclick en HTML)
// ============================================
window.abrirModalEditar = abrirModalEditar;
window.abrirModalEliminar = abrirModalEliminar;
