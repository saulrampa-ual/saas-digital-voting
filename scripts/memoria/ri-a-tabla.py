# Requisitos de información en tabla (reunión con el tutor del 04/12/2026: «los requisitos de información, igual en
# tabla», como en el documento de especificación de ejemplo). Uso desde la raíz del repo:
#   python scripts/memoria/ri-a-tabla.py            → muestra el resultado
#   python scripts/memoria/ri-a-tabla.py --write    → reescribe la sección en especificacion_detallada.tex
# Lee cada \subsection{RI-n: …} con sus líneas \textbf{Campo:}; los «Datos específicos» se separan por los nombres
# de dato de NAMES (en el orden del texto), de modo que el formato de cada dato se copia tal cual del original.
import re, sys

FILE = "Plantilla-TFM-Informatica-UAL/especificacion_detallada.tex"
NAMES = {
    "RI-1": ["Identificador de organización", "Nombre visible", "Estado", "Fecha de alta"],
    "RI-2": ["Identificador de usuario", "Organización", "Nombre y apellidos", "Correo electrónico", "Teléfono", "Rol",
             "Contraseña", "Segundo factor activado", "Estado de la cuenta", "Fecha del último acceso"],
    "RI-3": ["Identificador de votante", "Organización", "Nombre y apellidos", "Correo electrónico", "Teléfono",
             "Identificador externo"],
    "RI-4": ["Identificador del proceso", "Organización", "Título", "Descripción", "Fecha de apertura", "Fecha de cierre",
             "Estado", "Re-votación permitida"],
    "RI-5": ["Tipo de voto", "Pregunta", "Opciones (lista)", "Voto en blanco habilitado"],
    "RI-6": ["Identificador del voto", "Proceso", "Contenido del voto", "Fecha y hora de recepción", "Canal", "Estado"],
    "RI-7": ["Proceso", "Votante", "Ha votado", "Fecha y hora del último voto", "Canal del voto"],
    "RI-8": ["Código del recibo", "Proceso", "Fecha y hora de emisión", "Estado"],
    "RI-9": ["Número de secuencia", "Proceso", "Tipo de evento", "Fecha y hora", "Huella del evento",
             "Huella del evento anterior", "Huella final publicada"],
    "RI-10": ["Proceso", "Fecha del escrutinio", "Resultado por opción (lista)", "Votos en blanco", "Participación",
              "Huella del resultado", "Acta", "Fecha de generación del acta"],
    "RI-11": ["Identificador de notificación", "Proceso", "Votante", "Tipo", "Canal", "Plantilla",
              "Fecha y hora de envío", "Estado", "Número de reintentos"],
    "RI-12": ["Proceso", "Votante", "Enlace personal", "Fecha de caducidad del enlace", "Código de verificación (OTP)",
              "Fecha de caducidad del código", "Intentos fallidos", "Bloqueado hasta"],
    "RI-13": ["Identificador de acción", "Fecha y hora", "Usuario", "Organización", "Tipo de acción", "Objeto afectado",
              "Detalle"],
}
# Correcciones a la vez que el cambio de formato (se dicen en la respuesta al autor):
#  RI-2: faltaba el rol Gestor de censo; RI-13: el registro de la urna es RI-9, no RI-10;
#  RI-11 y RI-12: la petición de enlace desde el enlace general del proceso (D-70).
FIX_DATA = {
    ("RI-2", "Rol"): "Superadministrador, Administrador, Gestor de censo o Auditor",
    ("RI-11", "Tipo"): "Invitación, Recordatorio, Cierre o Enlace pedido (desde el enlace general del proceso, D-70)",
}
EXTRA_DATA = {"RI-12": [("Enlace general del proceso", "22 caracteres (identificador aleatorio, uno por proceso; D-70)")]}
FIX_TEXT = {("RI-13", "Comentarios"): ("(RI-10)", "(RI-9)")}

src = open(FILE, encoding="utf-8").read()
start = src.index("\\subsection{RI-1:")
end = src.index("\\section{Requisitos no funcionales}")
section = src[start:end]
blocks = re.split(r"(?=\\subsection\{RI-\d+:)", section)
out = []
for b in filter(str.strip, blocks):
    head = re.match(r"\\subsection\{(RI-\d+): ([^}]*)\}", b)
    rid, name = head.group(1), head.group(2)
    fields = dict(re.findall(r"\\textbf\{([^:}]+):\}\s*(.*?)\\par", b, re.S))
    data, pos, names = [], 0, NAMES[rid]
    text = fields["Datos específicos"].strip()
    starts = []
    for n in names:
        i = text.index(n + ":", pos)
        starts.append(i)
        pos = i + len(n) + 1
    for k, n in enumerate(names):
        a = starts[k] + len(n) + 1
        b_ = starts[k + 1] if k + 1 < len(names) else len(text)
        data.append((n, FIX_DATA.get((rid, n), text[a:b_].strip())))
    data += EXTRA_DATA.get(rid, [])
    for (r, f), (old, new) in FIX_TEXT.items():
        if r == rid:
            assert old in fields[f]; fields[f] = fields[f].replace(old, new)
    req = fields["Requisitos asociados"].strip().rstrip(".")
    title = f"{rid}: {name}"
    L = [f"\\cuSubsection{{{title}}}", "\\begin{longtable}{|p{\\cuLab}|p{\\riDato}|p{\\riFmt}|}",
         f"  \\caption{{{title}.}}\\label{{tab:{rid.lower()}}}\\\\",
         f"  \\hline \\multicolumn{{3}}{{|>{{\\columncolor{{cuHead}}}}p{{\\cuAll}}|}}{{\\textbf{{{title}}}}} \\\\ \\hline \\endfirsthead",
         f"  \\hline \\multicolumn{{3}}{{|>{{\\columncolor{{cuHead}}}}p{{\\cuAll}}|}}{{\\textbf{{{title}}} (continuación)}} \\\\ \\hline \\endhead",
         f"  \\cuLabel{{Objetivos}} & \\multicolumn{{2}}{{p{{\\riWide}}|}}{{{fields['Objetivos asociados'].strip()}}} \\\\* \\cuKeepHline",
         f"  \\cuLabel{{Requisitos}} & \\multicolumn{{2}}{{p{{\\riWide}}|}}{{{req}}} \\\\* \\cuKeepHline",
         f"  \\cuLabel{{Descripción}} & \\multicolumn{{2}}{{p{{\\riWide}}|}}{{{fields['Descripción'].strip()}}} \\\\ \\hline",
         "  \\cuLabel{Datos específicos} & \\textbf{Dato} & \\textbf{Formato} \\\\* \\cuKeepCline"]
    for k, (n, f) in enumerate(data):
        last = k == len(data) - 1
        L.append(f"  \\cuLabel{{}} & {n} & {f} \\\\ " + ("\\hline" if last else "\\cline{2-3}"))
    L.append(f"  \\cuLabel{{Comentarios}} & \\multicolumn{{2}}{{p{{\\riWide}}|}}{{{fields['Comentarios'].strip()}}} \\\\ \\hline")
    L.append("\\end{longtable}\n")
    out.append("\n".join(L))
new = "\n".join(out) + "\n"
if "--write" in sys.argv:
    open(FILE, "w", encoding="utf-8").write(src[:start] + new + src[end:])
    print(f"written: {len(out)} tables")
else:
    print(new)
