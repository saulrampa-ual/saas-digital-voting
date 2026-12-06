# Diagramas de casos de uso UML de la memoria (rehechos tras la reunión con el tutor del 04/12/2026).
#   cd Plantilla-TFM-Informatica-UAL/Figuras/diagramas && python ../../../scripts/memoria/dcu.py
#   → dcu_gestion.tex y dcu_votacion.tex (estilo en dcu_estilo.tex; main.tex con \dcunuevotrue)
# UML 2.5: actor = muñeco, caso de uso = elipse, límite del sistema = rectángulo, asociación = línea sin punta,
# generalización entre actores = flecha de triángulo hueco, «include»/«extend» = flecha discontinua.
# Columna 1: casos de uso principales. Columna 2: casos que extienden o se incluyen en otro (fila propia).
# Actores primarios a la izquierda, secundarios (sistemas externos) a la derecha. Cada perfil de gestión se
# asocia solo con sus casos; el actor abstracto «Persona de gestión» solo con lo común (iniciar sesión).
# Los permisos salen del código: roleGuard de frontend/src/app/app.routes.ts y Caller.java de cada servicio.

def diagram(title, ucs, left, right, deps=(), abstract=None, width=4.2, step=1.2, notes=()):
    """ucs: (key, code, name, column 0|1); left/right: (key, label, [cases], y or None);
    deps: (from, to, kind) with kind include|extend; abstract: (key, label, case, [children])."""
    L = [f"% {title}. Generado por scripts/memoria/dcu.py; no editar a mano.", "\\begin{tikzpicture}"]
    ys, xs = {}, {}
    x0, x1 = 0.0, width + 1.2
    for i, (k, code, name, col) in enumerate(ucs):
        ys[k] = -i * step
        xs[k] = x0 if col == 0 else x1
        label = f"{code}\\\\{name}" if code else name
        L.append(f"\\node[uc,minimum width={width}cm,text width={width - .9:.2f}cm] ({k}) at ({xs[k]:.2f},{ys[k]:.2f}) {{{label}}};")
    has_col1 = any(c == 1 for *_, c in ucs)
    left_edge = x0 - width / 2 - 0.45
    right_edge = (x1 if has_col1 else x0) + width / 2 + 0.45
    top, bot = 0.95, -(len(ucs) - 1) * step - 0.75
    L.append(f"\\draw[boundary] ({left_edge:.2f},{top}) rectangle ({right_edge:.2f},{bot:.2f});")
    L.append(f"\\node[anchor=south west,font=\\sffamily\\small\\bfseries] at ({left_edge:.2f},{top}) {{{title}}};")
    ax_l, ax_r = left_edge - 2.2, right_edge + 2.2
    pos = {}
    for side, actors, x in (("west", left, ax_l), ("east", right, ax_r)):
        for name, label, cases, y in actors:
            y = y if y is not None else sum(ys[c] for c in cases) / len(cases)
            pos[name] = y
            L.append(f"\\actor{{{name}}}{{{x:.2f},{y:.2f}}}{{{label}}}")
            for c in cases:
                anchor = side if xs[c] == x0 or side == "east" else "west"
                L.append(f"\\draw[assoc] ({name}) -- ({c}.{anchor});")
    for a, b, kind in deps:
        L.append(f"\\draw[dep] ({a}) -- node[deplabel,sloped] {{«{kind}»}} ({b});")
    for case, text in notes:
        L.append(f"\\node[note,anchor=west] at ($({case}.east)+(.25,0)$) {{{text}}};")
    if abstract:
        aname, alabel, acase, children = abstract
        cy = [pos[n] for n in children]
        L.append(f"\\actor{{{aname}}}{{{ax_l - 3.0:.2f},{(max(cy) + min(cy)) / 2:.2f}}}{{{alabel}}}")
        for n in children:
            L.append(f"\\draw[gen] ($({n})+(-.3,0)$) -- ($({aname})+(.3,0)$);")
        L.append(f"\\draw[assoc] ({aname}) ++(0,.6) |- ({acase}.west);")
    L.append("\\end{tikzpicture}")
    return "\n".join(L) + "\n"

gestion = diagram("VeriVoto · consola de gestión",
    [("rf04", "RF-04 / RF-05a", "Iniciar sesión (contraseña y código)", 0),
     ("rf01", "RF-01", "Gestionar organizaciones", 0),
     ("rf02", "RF-02", "Gestionar personas de gestión y roles", 0),
     ("rf03", "RF-03", "Gestionar el censo (crear, importar, editar)", 0),
     ("rf03c", "RF-03", "Consultar censos", 0),
     ("rf06", "RF-06", "Crear y configurar proceso", 0),
     ("lista", "", "Crear censo con una lista de correos", 1),
     ("rf07", "RF-07", "Programar y archivar proceso", 0),
     ("rf14", "RF-14", "Consultar participación", 0),
     ("rf17", "RF-17", "Gestionar avisos y recordatorios", 0),
     ("compartir", "", "Compartir el enlace general (WhatsApp)", 1),
     ("rf18", "RF-18", "Gestionar datos personales (RGPD)", 0),
     ("rf21k", "RF-21", "Gestionar claves de la API", 0),
     ("proc", "RF-07", "Consultar procesos", 0),
     ("csv", "RF-15", "Exportar resultados (CSV)", 1),
     ("rf15", "RF-15", "Consultar resultados", 0),
     ("rf16", "RF-16", "Generar acta (PDF)", 1),
     ("rf19", "RF-19", "Consultar trazabilidad", 0),
     ("rf12", "RF-12", "Verificar el registro de la urna", 0),
     ("rf21", "RF-21", "Consultar procesos, participación y resultados por la API", 0)],
    [("super", "Superadministrador", ["rf01", "rf02"], None),
     ("censo", "Gestor de censo", ["rf03"], None),
     ("admin", "Administrador de organización",
      ["rf02", "rf03c", "rf06", "rf07", "rf14", "rf17", "rf18", "rf21k", "proc", "rf15", "rf19"], None),
     ("audit", "Auditor", ["proc", "rf15", "rf19", "rf12"], None),
     ("integ", "Sistema de integración", ["rf21"], None)],
    [("idp", "Proveedor de identidad (Keycloak)", ["rf04"], 0.0),
     ("correo", "Servicio de correo", ["rf04", "rf17"], None)],
    deps=[("lista", "rf06", "extend"), ("compartir", "rf17", "extend"),
          ("csv", "rf15", "extend"), ("rf16", "rf15", "extend")],
    abstract=("gest", "Persona de gestión", "rf04", ["super", "censo", "admin", "audit"]),
    width=4.8, step=1.25)

votacion = diagram("VeriVoto · votación",
    [("rf08", "RF-08", "Acceder con el enlace personal y el código", 0),
     ("pedir", "", "Pedir mi enlace desde el enlace general", 1),
     ("rf09", "RF-09", "Emitir el voto", 0),
     ("pdfrecibo", "RF-10", "Descargar comprobante (PDF con QR)", 1),
     ("rf10", "RF-10", "Comprobar el recibo", 0),
     ("pdfacta", "RF-16", "Descargar el acta (PDF)", 1),
     ("rf15", "RF-15", "Consultar el resultado", 0),
     ("rf13b", "RF-13", "Comprobar la huella del resultado", 1),
     ("rf17", "RF-17", "Enviar invitaciones, recordatorios y avisos", 0),
     ("rf13", "RF-13", "Escrutar al cierre", 0)],
    [("votante", "Votante", ["rf08", "rf09", "rf10", "rf15"], None),
     ("publico", "Cualquier persona con el enlace público", ["rf10", "rf15"], None),
     ("reloj", "Temporizador del sistema", ["rf17", "rf13"], None)],
    [("correo", "Servicio de correo", ["rf08", "rf17"], None)],
    deps=[("pedir", "rf08", "extend"), ("rf09", "rf08", "include"), ("pdfrecibo", "rf09", "extend"),
          ("rf15", "rf13b", "include"), ("pdfacta", "rf15", "extend")],
    width=4.8, step=1.35)

open("dcu_gestion.tex", "w", encoding="utf-8").write(gestion)
open("dcu_votacion.tex", "w", encoding="utf-8").write(votacion)
