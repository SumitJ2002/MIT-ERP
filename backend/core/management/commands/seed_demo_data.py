from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from core.models import (
    Announcement,
    Assessment,
    AssessmentScore,
    Attendance,
    AuditLog,
    Batch,
    ClassSession,
    Course,
    CourseModule,
    CourseModulePackage,
    Department,
    Enquiry,
    Enrollment,
    EnrollmentModule,
    Faculty,
    FacultyReport,
    FacultyTask,
    FeeRecord,
    LeaveRequest,
    ManagingStaff,
    Payment,
    StatusHistory,
    Student,
    SyllabusProgress,
    SyllabusTopic,
)
from core.serializers import sync_fee_record_status


MILESTONE_CATALOG = [
    (
        "Master Diploma",
        "Career-oriented 20–36 week Master Diploma tracks from milestone.ac.in with live projects, Govt./Autodesk/MIT certification, and placement support.",
        [
            (
                "Masters In Data Analysis and Data Science with AI",
                36,
                Decimal("58000.00"),
                "AI-integrated analytics, BI dashboards, Python data science, and machine learning master track.",
                ["Advance Excel", "SQL", "Power BI & Tableau", "Python for Data Science", "Machine Learning & AI"],
            ),
            (
                "Masters in Python Full Stack Development",
                24,
                Decimal("48000.00"),
                "Comprehensive frontend and Python backend engineering master diploma.",
                ["HTML5, CSS3 & JavaScript", "React UI", "Core Python & OOP", "Django & REST APIs", "PostgreSQL & Deployment"],
            ),
            (
                "Masters in Java Full Stack Development",
                24,
                Decimal("48000.00"),
                "Enterprise Java and modern web frontend development master diploma.",
                ["Frontend Web Design", "Core & Advanced Java", "Spring Boot & Microservices", "MySQL & REST Integration"],
            ),
            (
                "Masters In Product Design & Analysis",
                24,
                Decimal("52000.00"),
                "100% job-oriented CAD/CAM/CAE mechanical product design & FEA master diploma.",
                ["AutoCAD Mechanical", "SolidWorks", "CATIA V5", "Siemens NX / Creo", "ANSYS Workbench & Fluent"],
            ),
            (
                "Masters in Civil Design",
                32,
                Decimal("50000.00"),
                "Infrastructure planning, structural modeling, and BIM analysis master diploma.",
                ["AutoCAD Civil 3D", "Revit Structure", "STAAD.Pro", "ETABS", "Tekla Structures"],
            ),
            (
                "Masters in Interior Design",
                32,
                Decimal("46000.00"),
                "Space planning, CAD interior detailing, 3D modeling, and V-Ray rendering master diploma.",
                ["AutoCAD Interior", "SketchUp", "3ds Max", "V-Ray Rendering", "Interior Portfolio Project"],
            ),
            (
                "Masters in Industrial Automation",
                20,
                Decimal("45000.00"),
                "Electrical schematic engineering, PLC/SCADA programming, HMI, and MCC & VFD control systems.",
                ["Electrical AutoCAD", "PLC Programming", "SCADA Systems", "HMI & E-Plan", "MCC & VFD Panels"],
            ),
            (
                "Masters in Architectural BIM",
                32,
                Decimal("50000.00"),
                "End-to-end architectural BIM modeling, Navisworks coordination, lighting, and photorealistic visualization.",
                ["AutoCAD Architecture", "Revit Architecture", "Navisworks", "3ds Max & V-Ray", "Lighting Design"],
            ),
        ],
    ),
    (
        "Data Science / IT",
        "Data analytics, business intelligence, AI/ML postgraduate programs, and full stack web development courses from milestone.ac.in.",
        [
            ("PG in Data Science with AI & ML", 24, Decimal("46000.00"), "Postgraduate training in statistics, machine learning, deep learning, and GenAI.", ["Python & Statistics", "Supervised & Unsupervised ML", "Deep Learning & NLP"]),
            ("PG in Data Analytics", 24, Decimal("42000.00"), "Decision-oriented analytics with Excel, SQL, Power BI, and Tableau.", ["Advance Excel", "SQL Querying", "Power BI & Tableau"]),
            ("Python Full Stack Development", 16, Decimal("38000.00"), "Full stack engineering with React, Python, Django, and REST APIs.", ["Frontend UI (HTML/CSS/React)", "Python & Django", "REST APIs & Database"]),
            ("Java Full Stack Development", 16, Decimal("38000.00"), "Full stack enterprise engineering with Java, Spring Boot, and modern JS.", ["Web UI Foundations", "Java & Spring Boot", "REST & SQL Integration"]),
            ("MERN Stack Development", 16, Decimal("36000.00"), "JavaScript full stack using MongoDB, Express, React, and Node.js.", ["MongoDB & Express", "React Frontend", "Node.js APIs"]),
            ("MEAN Stack Development", 16, Decimal("36000.00"), "Enterprise JS web stack using MongoDB, Express, Angular, and Node.js.", ["MongoDB & Express", "Angular Framework", "Node.js Services"]),
            ("Python Programming with Data Science", 8, Decimal("18000.00"), "Applied Python programming with NumPy, Pandas, and exploratory data analysis.", ["Core Python", "NumPy & Pandas", "Data Visualization"]),
            ("Python Programming", 6, Decimal("12000.00"), "Foundation Python syntax, OOP, data structures, and scripting.", ["Python Fundamentals", "Data Structures & OOP"]),
            ("Power BI", 6, Decimal("14000.00"), "Microsoft Power BI modeling, Power Query, DAX, and executive dashboards.", ["Power Query & Data Modeling", "DAX & Interactive Dashboards"]),
            ("Tableau", 6, Decimal("14000.00"), "Visual data storytelling, calculated fields, and interactive Tableau stories.", ["Visual Analytics & Charts", "Calculated Fields & Dashboards"]),
            ("Advance Excel", 6, Decimal("9500.00"), "Advanced formulas, lookups, pivot analytics, and reporting automation.", ["Formulas, Lookups & Pivots", "Dashboards & Macros"]),
            ("SQL", 6, Decimal("10500.00"), "Relational database design, complex joins, subqueries, and performance.", ["Relational Queries & Joins", "Views, Procedures & Tuning"]),
        ],
    ),
    (
        "Mechanical",
        "Mechanical CAD/CAM/CAE, SolidWorks, NX, CATIA, Creo, ANSYS, Revit MEP BIM, HVAC, and GD&T training from milestone.ac.in.",
        [
            ("Mechanical Draughtsman", 12, Decimal("22000.00"), "Engineering projections, sectional views, and mechanical drafting standards.", ["Engineering Projections", "Mechanical Detailing & BOM"]),
            ("AutoCAD Mechanical", 8, Decimal("14000.00"), "Precision 2D mechanical drafting, tolerances, and assembly plotting.", ["2D Mechanical Drafting", "Assemblies & Plotting"]),
            ("Solidworks", 8, Decimal("18000.00"), "Parametric 3D part modeling, sheet metal, weldments, and assemblies.", ["Part & Sheet Metal Modeling", "Assembly & Surface Design"]),
            ("NX", 8, Decimal("20000.00"), "Siemens NX parametric design, surfacing, and production drafting.", ["Siemens NX Modeling", "Assemblies & Drafting"]),
            ("Catia", 8, Decimal("20000.00"), "CATIA V5 automotive/aerospace solid and generative surface design.", ["CATIA V5 Sketcher & Part Design", "Generative Shape & Assembly"]),
            ("Creo", 8, Decimal("18000.00"), "PTC Creo parametric modeling, assemblies, and sheet metal detailing.", ["PTC Creo Part & Assembly", "Sheet Metal & Detailing"]),
            ("Inventor", 8, Decimal("17000.00"), "Autodesk Inventor 3D mechanical design and dynamic simulation.", ["Parametric Parts & Assemblies", "Simulation & Drawings"]),
            ("Fusion360", 8, Decimal("16000.00"), "Cloud CAD/CAM product design, generative modeling, and CNC toolpaths.", ["Cloud CAD/CAM Modeling", "Toolpaths & Prototyping"]),
            ("Revit MEP BIM", 8, Decimal("20000.00"), "Mechanical, electrical, and plumbing BIM modeling and clash checks.", ["HVAC & Plumbing Modeling", "Electrical MEP & Coordination"]),
            ("Ansys", 8, Decimal("21000.00"), "FEA structural stress analysis and CFD thermal/fluid simulation in ANSYS.", ["ANSYS Structural FEA", "CFD Fluent & Thermal"]),
            ("HVAC", 12, Decimal("24000.00"), "Heat load calculations, duct sizing, chilled water design, and drafting.", ["Heat Load & Ducting", "Chilled Water & MEP Layouts"]),
            ("GD&T", 12, Decimal("16000.00"), "ASME Y14.5 geometric dimensioning, datums, and tolerance stack-up.", ["Datums & Feature Controls", "Tolerance Stack-Up Analysis"]),
        ],
    ),
    (
        "Architectural BIM",
        "Architectural drafting, AutoCAD Architecture, SketchUp, Revit Architecture, 3ds Max, V-Ray, Lighting Design, and Navisworks from milestone.ac.in.",
        [
            ("Architectural Draughtsman", 12, Decimal("22000.00"), "Architectural plans, elevations, sections, and municipal submission drawings.", ["Plans, Elevations & Sections", "Working Drawings"]),
            ("AutoCAD Architecture", 8, Decimal("14000.00"), "2D/3D architectural CAD drafting, layers, blocks, and schedules.", ["Architectural 2D Layouts", "Schedules & Plotting"]),
            ("Sketchup", 4, Decimal("11000.00"), "Fast 3D architectural massing, components, and presentation scenes.", ["3D Massing & Modeling", "Materials & Presentation Scenes"]),
            ("Revit Architecture", 8, Decimal("20000.00"), "BIM architectural modeling, custom families, schedules, and sheet sets.", ["BIM Walls, Roofs & Families", "Schedules & Sheets"]),
            ("3Ds Max", 8, Decimal("18000.00"), "Architectural visualization, poly modeling, cameras, and walkthroughs.", ["Architectural Modeling", "Lighting & Camera Staging"]),
            ("Vray", 2, Decimal("9000.00"), "Photorealistic material shaders, natural lighting, and render passes.", ["Materials & Shaders", "Interior/Exterior Renders"]),
            ("Lighting Design", 6, Decimal("15000.00"), "Interior and facade lighting concepts, lux planning, and fixture schedules.", ["Architectural Lighting Principles", "Lux Simulation & Layouts"]),
            ("Navisworks", 4, Decimal("14000.00"), "BIM coordination, clash detection reports, and 4D time-liner simulation.", ["Clash Detection", "4D Construction Timeliner"]),
        ],
    ),
    (
        "Civil BIM",
        "Civil drafting, AutoCAD Civil 3D, Revit Structure, Tekla, STAAD.Pro, and ETABS courses from milestone.ac.in.",
        [
            ("Civil Draughtsman", 12, Decimal("21000.00"), "Civil site plans, surveying drafting, and structural reinforcement drawings.", ["Surveying & Civil Drafting", "RCC Detailing Drawings"]),
            ("AutoCAD Civil", 8, Decimal("16000.00"), "Terrain surfaces, road alignments, grading, and corridor design.", ["Surfaces & Alignments", "Corridors & Grading"]),
            ("Revit Structure", 8, Decimal("19000.00"), "Structural BIM beams, columns, foundations, and rebar detailing.", ["Structural Framing & Foundations", "Rebar & Schedules"]),
            ("Tekla", 8, Decimal("22000.00"), "Steel connection detailing, precast concrete BIM, and fabrication drawings.", ["Steel Modeling & Connections", "Fabrication & GA Drawings"]),
            ("Staad Pro", 8, Decimal("18000.00"), "Structural frame modeling, wind/seismic load cases, and RCC/steel design.", ["Frame Modeling & Load Cases", "RCC & Steel Code Design"]),
            ("Etabs", 4, Decimal("16000.00"), "Multi-storey building modeling, response spectrum seismic analysis, and shear walls.", ["Multi-Storey Modeling", "Seismic & Shear Wall Analysis"]),
        ],
    ),
    (
        "Interior Design",
        "Interior planning, AutoCAD Interior, SketchUp, 3ds Max, and V-Ray rendering courses from milestone.ac.in.",
        [
            ("Interior Draughtsman", 12, Decimal("22000.00"), "Residential and commercial space planning, false ceiling, and joinery plans.", ["Space Planning & Furniture", "Services & Ceiling Layouts"]),
            ("AutoCAD Interior", 8, Decimal("14000.00"), "Precision 2D interior elevations, millwork details, and working drawings.", ["Interior Elevations & Joinery", "Working Drawing Sets"]),
            ("Sketchup", 4, Decimal("11000.00"), "Rapid interior 3D concepts, custom furniture blocks, and scene walkthroughs.", ["Interior 3D Modeling", "Material Libraries & Scenes"]),
            ("3Ds Max", 8, Decimal("18000.00"), "Detailed furniture modeling, interior cameras, and photorealistic staging.", ["Furniture & Room Modeling", "Camera & Studio Lighting"]),
            ("Vray", 2, Decimal("9000.00"), "V-Ray shaders, IES lighting, and post-production rendering workflows.", ["V-Ray Interior Shaders", "Lighting & High-Res Output"]),
        ],
    ),
    (
        "Industrial Automation",
        "Electrical AutoCAD, PLC/SCADA, E-Plan, HMI, and MCC & VFD industrial automation courses from milestone.ac.in.",
        [
            ("Electrical AutoCAD", 8, Decimal("16000.00"), "Electrical schematics, ladder wiring diagrams, PLC I/O, and panel BOMs.", ["Control & Power Schematics", "Panel Layouts & BOM"]),
            ("PLC Scada", 8, Decimal("22000.00"), "Industrial PLC ladder logic, timers/counters, analog scaling, and SCADA screens.", ["PLC Ladder Programming", "SCADA Visualization & Alarms"]),
            ("E-Plan", 2, Decimal("12000.00"), "Automated electrical CAE schematic design, terminal strips, and wire numbering.", ["E-Plan Schematics & Macros", "Terminal & Cable Reports"]),
            ("HMI", 2, Decimal("11000.00"), "Human Machine Interface screen navigation, tag binding, and fault diagnostics.", ["HMI Screen Design", "PLC Tag Binding & Alarms"]),
            ("MCC & VFD", 2, Decimal("12000.00"), "Motor Control Center panel logic and Variable Frequency Drive commissioning.", ["MCC Switchgear & Starters", "VFD Parameterization & Control"]),
        ],
    ),
    (
        "Graphic Design",
        "Visual design, Photoshop, InDesign, Illustrator, CorelDRAW, and Premiere Pro Video Editing courses from milestone.ac.in.",
        [
            ("Adobe Photoshop", 8, Decimal("14000.00"), "Raster compositing, retouching, color grading, and social/brand creatives.", ["Retouching & Masking", "Digital Brand Creatives"]),
            ("Indesign", 6, Decimal("12000.00"), "Editorial multi-page layouts, master pages, typography, and print prepress.", ["Editorial Grids & Typography", "Magazines & Print Export"]),
            ("Adobe Illustrator", 8, Decimal("14000.00"), "Vector branding, bezier illustration, packaging dielines, and typography.", ["Vector Logos & Bezier Art", "Packaging & Brand Identity"]),
            ("Coreldraw", 8, Decimal("12000.00"), "Commercial print layouts, signage vectors, brochures, and color separation.", ["Vector Design & Signage", "Print Pre-Press Production"]),
            ("Video Editing", 6, Decimal("15000.00"), "Adobe Premiere Pro timeline workflows, transitions, audio sync, and color correction.", ["Timeline Cutting & Motion", "Color Grading & Audio Mix"]),
        ],
    ),
    (
        "Vocational Courses",
        "Practical skill-building foundation courses from milestone.ac.in for fast job readiness.",
        [
            ("Draughtsman + AutoCAD", 12, Decimal("18000.00"), "Combined technical drawing fundamentals and AutoCAD 2D/3D vocational track.", ["Technical Drawing Basics", "AutoCAD Practical Drafting"]),
            ("Advance Excel", 6, Decimal("9000.00"), "Spreadsheet mastery with lookups, pivot dashboards, and MIS reports.", ["MIS Formulas & Lookups", "Pivot Dashboards"]),
            ("Power BI", 6, Decimal("13000.00"), "Self-service business intelligence reports, data cleanup, and visual KPIs.", ["Power Query Cleanup", "Visual KPI Dashboards"]),
            ("Python", 6, Decimal("11000.00"), "Practical Python basics for automation scripts, lists, and file handling.", ["Python Syntax & Logic", "Automation Scripts"]),
            ("Web Development Course", 12, Decimal("20000.00"), "Responsive websites using HTML5, CSS3, Bootstrap, and JavaScript.", ["HTML5, CSS3 & Bootstrap", "Interactive JavaScript Projects"]),
        ],
    ),
]


class Command(BaseCommand):
    help = "Wipe all non-admin data and seed Milestone Institute (milestone.ac.in) departments, courses, and fresh demo data."

    def add_arguments(self, parser):
        parser.add_argument(
            "--student-password",
            default="Student@123",
            help="Password assigned to seeded student user accounts.",
        )
        parser.add_argument(
            "--faculty-password",
            default="Faculty@123",
            help="Password assigned to seeded faculty user accounts.",
        )
        parser.add_argument(
            "--staff-password",
            default="Staff@123",
            help="Password assigned to seeded managing staff user accounts.",
        )

    def handle(self, *args, **options):
        User = get_user_model()
        admin_filter = Q(is_superuser=True) | Q(role=User.Role.ADMIN)
        admin_user = (
            User.objects.filter(admin_filter, is_active=True).order_by("id").first()
            or User.objects.filter(admin_filter).order_by("id").first()
        )
        if not admin_user:
            raise CommandError("No admin or superuser account exists. Create an admin first before resetting data.")

        with transaction.atomic():
            deleted_counts = self._wipe_non_admin_data(User, admin_filter)
            seeded_counts = self._seed_milestone_dataset(
                User=User,
                admin_user=admin_user,
                student_password=options["student_password"],
                faculty_password=options["faculty_password"],
                staff_password=options["staff_password"],
            )

        cache.clear()

        self.stdout.write(
            self.style.SUCCESS(
                "Reset & milestone.ac.in seed complete. Preserved admin user(s): "
                f"{User.objects.filter(admin_filter).count()} | "
                f"Removed records: {sum(deleted_counts.values())} | "
                f"Seeded: {seeded_counts['departments']} departments, "
                f"{seeded_counts['courses']} courses, "
                f"{seeded_counts['modules']} modules, "
                f"{seeded_counts['packages']} packages, "
                f"{seeded_counts['managing_staff']} managing staff, "
                f"{seeded_counts['faculty']} faculty, "
                f"{seeded_counts['students']} students, "
                f"{seeded_counts['batches']} batches, "
                f"{seeded_counts['sessions']} sessions, "
                f"{seeded_counts['attendance']} attendance rows, "
                f"{seeded_counts['payments']} payments, "
                f"{seeded_counts['announcements']} notices, "
                f"{seeded_counts['enquiries']} enquiries, "
                f"{seeded_counts['assessments']} assessments."
            )
        )

    def _wipe_non_admin_data(self, User, admin_filter):
        """Delete all operational records and non-admin accounts in FK-safe order."""
        models_in_order = [
            AuditLog,
            StatusHistory,
            AssessmentScore,
            Assessment,
            LeaveRequest,
            Enquiry,
            Announcement,
            FacultyReport,
            FacultyTask,
            SyllabusProgress,
            SyllabusTopic,
            Payment,
            FeeRecord,
            Attendance,
            ClassSession,
            EnrollmentModule,
            Enrollment,
            Batch,
            CourseModulePackage,
            CourseModule,
            Course,
            Student,
            Faculty,
            ManagingStaff,
            Department,
        ]
        counts = {}
        for model in models_in_order:
            deleted, _ = model.objects.all().delete()
            counts[model.__name__] = deleted
        user_deleted, _ = User.objects.exclude(admin_filter).delete()
        counts["NonAdminUser"] = user_deleted
        return counts

    def _seed_milestone_dataset(self, User, admin_user, student_password, faculty_password, staff_password):
        now_local = timezone.localtime(timezone.now())
        today = now_local.date()

        # 1. Seed official Departments, Courses, Modules, and Packages from milestone.ac.in
        departments = {}
        courses_by_key = {}
        modules_by_course = {}
        default_pkg_by_course = {}
        modules_created = 0
        packages_created = 0

        for dept_name, dept_desc, course_specs in MILESTONE_CATALOG:
            dept = Department.objects.create(name=dept_name, description=dept_desc, is_active=True)
            departments[dept_name] = dept
            for course_name, weeks, std_fee, course_desc, mod_names in course_specs:
                course = Course.objects.create(
                    name=course_name,
                    department=dept,
                    description=course_desc,
                    duration_weeks=weeks,
                    duration_months=max(1, round(weeks / 4)) if weeks >= 4 else None,
                    standard_fee=std_fee,
                    is_active=True,
                )
                c_key = (dept_name, course_name)
                courses_by_key[c_key] = course

                course_mods = []
                for pos, mod_name in enumerate(mod_names, start=1):
                    mod = CourseModule.objects.create(course=course, name=mod_name, position=pos)
                    course_mods.append(mod)
                    modules_created += 1
                modules_by_course[c_key] = course_mods

                pkg = CourseModulePackage.objects.create(
                    course=course,
                    name=f"{course_name} (Full Track)",
                    fee=std_fee,
                    is_default=True,
                )
                pkg.courses.set([course])
                pkg.modules.set(course_mods)
                default_pkg_by_course[c_key] = pkg
                packages_created += 1

        # Add a multi-course BIM & Structural combo package
        pkg_bim_combo = CourseModulePackage.objects.create(
            course=courses_by_key[("Master Diploma", "Masters in Architectural BIM")],
            name="Arch + Structural BIM Dual Track",
            fee=Decimal("68000.00"),
            is_default=False,
        )
        arch_course = courses_by_key[("Architectural BIM", "Revit Architecture")]
        civil_course = courses_by_key[("Civil BIM", "Staad Pro")]
        pkg_bim_combo.courses.set([arch_course, civil_course])
        pkg_bim_combo.modules.set([*modules_by_course[("Architectural BIM", "Revit Architecture")], *modules_by_course[("Civil BIM", "Staad Pro")]])
        packages_created += 1

        # 2. Seed fresh Faculty across Milestone departments
        faculty = {}
        faculty_specs = [
            ("nitin", "nitin.sawant", "Nitin Sawant", "nitin.sawant@milestone-erp.test", "+91 98201 41001", "Mechanical"),
            ("pallavi", "pallavi.joshi", "Pallavi Joshi", "pallavi.joshi@milestone-erp.test", "+91 98201 41002", "Architectural BIM"),
            ("saurabh", "saurabh.kulkarni", "Saurabh Kulkarni", "saurabh.kulkarni@milestone-erp.test", "+91 98201 41003", "Civil BIM"),
            ("pranjal", "pranjal.desai", "Pranjal Desai", "pranjal.desai@milestone-erp.test", "+91 98201 41004", "Data Science / IT"),
            ("manasi", "manasi.gokhale", "Manasi Gokhale", "manasi.gokhale@milestone-erp.test", "+91 98201 41005", "Interior Design"),
            ("onkar", "onkar.bhide", "Onkar Bhide", "onkar.bhide@milestone-erp.test", "+91 98201 41006", "Industrial Automation"),
            ("kalyani", "kalyani.patil", "Kalyani Patil", "kalyani.patil@milestone-erp.test", "+91 98201 41007", "Graphic Design"),
            ("tushar", "tushar.rane", "Tushar Rane", "tushar.rane@milestone-erp.test", "+91 98201 41008", "Master Diploma"),
        ]
        for key, username, name, email, mobile, dept_name in faculty_specs:
            user = User.objects.create_user(
                username=username,
                email=email,
                password=faculty_password,
                role=User.Role.FACULTY,
                first_name=name.split()[0],
                last_name=" ".join(name.split()[1:]),
            )
            faculty[key] = Faculty.objects.create(
                user=user,
                name=name,
                email=email,
                mobile=mobile,
                department=dept_name,
                is_active=True,
            )

        # 2b. Seed fresh Managing Staff across key institute responsibilities
        managing_staff = []
        staff_specs = [
            ("rohan.deshmukh", "Rohan Deshmukh", "rohan.deshmukh@milestone-erp.test", "+91 98201 42001", "Admissions Manager, Fees & Discounts, Student Support"),
            ("sneha.kamat", "Sneha Kamat", "sneha.kamat@milestone-erp.test", "+91 98201 42002", "Operations Coordinator, Events & News"),
            ("vikram.shetty", "Vikram Shetty", "vikram.shetty@milestone-erp.test", "+91 98201 42003", "Fees & Discounts, Student Support"),
        ]
        for username, name, email, mobile, designation in staff_specs:
            user = User.objects.create_user(
                username=username,
                email=email,
                password=staff_password,
                role=User.Role.STAFF,
                first_name=name.split()[0],
                last_name=" ".join(name.split()[1:]),
            )
            managing_staff.append(
                ManagingStaff.objects.create(
                    user=user,
                    name=name,
                    email=email,
                    mobile=mobile,
                    designation=designation,
                    is_active=True,
                )
            )

        # 3. Seed Batches tied to authentic Milestone course modules
        def get_mod(dept_name, course_name, index=0):
            return modules_by_course[(dept_name, course_name)][index]

        batches = {}
        batch_specs = [
            ("b_md_pyfs", ("Master Diploma", "Masters in Python Full Stack Development"), 3, "MD-PyFS-Django-Morning", today - timedelta(days=18), today + timedelta(days=45), Batch.Status.ACTIVE, ["pranjal", "tushar"]),
            ("b_ds_pbi", ("Data Science / IT", "Power BI"), 0, "DS-PowerBI-Afternoon", today - timedelta(days=15), today + timedelta(days=30), Batch.Status.ACTIVE, ["pranjal"]),
            ("b_mech_sw", ("Mechanical", "Solidworks"), 0, "MECH-SolidWorks-Morning", today - timedelta(days=20), today + timedelta(days=35), Batch.Status.ACTIVE, ["nitin"]),
            ("b_arch_rev", ("Architectural BIM", "Revit Architecture"), 0, "ARCH-RevitBIM-Midday", today - timedelta(days=16), today + timedelta(days=38), Batch.Status.ACTIVE, ["pallavi"]),
            ("b_civ_staad", ("Civil BIM", "Staad Pro"), 0, "CIV-STAADPro-Evening", today - timedelta(days=14), today + timedelta(days=40), Batch.Status.ACTIVE, ["saurabh"]),
            ("b_int_max", ("Interior Design", "3Ds Max"), 0, "INT-3DsMax-Studio", today - timedelta(days=45), today - timedelta(days=8), Batch.Status.COMPLETED, ["manasi"]),
            ("b_auto_plc", ("Industrial Automation", "PLC Scada"), 0, "AUTO-PLC-Scada-Batch", today - timedelta(days=12), today + timedelta(days=32), Batch.Status.ACTIVE, ["onkar"]),
            ("b_gfx_ps", ("Graphic Design", "Adobe Photoshop"), 0, "GFX-Photoshop-Upcoming", today + timedelta(days=6), today + timedelta(days=60), Batch.Status.PLANNED, ["kalyani"]),
        ]
        for key, c_key, mod_idx, name, start_d, end_d, status_val, fac_keys in batch_specs:
            course = courses_by_key[c_key]
            mod = get_mod(c_key[0], c_key[1], mod_idx)
            batch = Batch.objects.create(
                course=course,
                module=mod,
                name=name,
                start_date=start_d,
                end_date=end_d,
                schedule=[],
                status=status_val,
            )
            batch.faculty.set([faculty[fk] for fk in fac_keys])
            batches[key] = batch

        # 4. Seed fresh Students (12 Active + 1 Archived)
        students = {}
        student_specs = [
            ("aditya", "MIT-2026-101", "Aditya Kadam", "aditya.kadam@student-mit.test", "+91 98190 50101", "Master Diploma", today - timedelta(days=24), Student.Status.ACTIVE),
            ("saloni", "MIT-2026-102", "Saloni Parab", "saloni.parab@student-mit.test", "+91 98190 50102", "Data Science / IT", today - timedelta(days=22), Student.Status.ACTIVE),
            ("hrishikesh", "MIT-2026-103", "Hrishikesh More", "hrishikesh.more@student-mit.test", "+91 98190 50103", "Mechanical", today - timedelta(days=21), Student.Status.ACTIVE),
            ("tanmay", "MIT-2026-104", "Tanmay Shinde", "tanmay.shinde@student-mit.test", "+91 98190 50104", "Mechanical", today - timedelta(days=20), Student.Status.ACTIVE),
            ("kshitija", "MIT-2026-105", "Kshitija Sawant", "kshitija.sawant@student-mit.test", "+91 98190 50105", "Architectural BIM", today - timedelta(days=19), Student.Status.ACTIVE),
            ("pratik", "MIT-2026-106", "Pratik Gaikwad", "pratik.gaikwad@student-mit.test", "+91 98190 50106", "Civil BIM", today - timedelta(days=18), Student.Status.ACTIVE),
            ("sayali", "MIT-2026-107", "Sayali Chavan", "sayali.chavan@student-mit.test", "+91 98190 50107", "Interior Design", today - timedelta(days=16), Student.Status.ACTIVE),
            ("nikhil", "MIT-2026-108", "Nikhil Pawar", "nikhil.pawar@student-mit.test", "+91 98190 50108", "Industrial Automation", today - timedelta(days=15), Student.Status.ACTIVE),
            ("ashwini", "MIT-2026-109", "Ashwini Salunkhe", "ashwini.salunkhe@student-mit.test", "+91 98190 50109", "Graphic Design", today - timedelta(days=12), Student.Status.ACTIVE),
            ("omkar_v", "MIT-2026-110", "Omkar Vichare", "omkar.vichare@student-mit.test", "+91 98190 50110", "Data Science / IT", today - timedelta(days=11), Student.Status.ACTIVE),
            ("vaishnavi", "MIT-2026-111", "Vaishnavi Thakur", "vaishnavi.thakur@student-mit.test", "+91 98190 50111", "Architectural BIM", today - timedelta(days=10), Student.Status.ACTIVE),
            ("yashwant", "MIT-2026-112", "Yashwant Naik", "yashwant.naik@student-mit.test", "+91 98190 50112", "Vocational Courses", today - timedelta(days=8), Student.Status.ACTIVE),
            ("rohit_arch", "MIT-2026-113", "Rohit Kulkarni", "rohit.kulkarni@student-mit.test", "+91 98190 50113", "Mechanical", today - timedelta(days=60), Student.Status.ARCHIVED),
        ]
        for key, adm_no, name, email, mobile, dept_name, adm_date, st_status in student_specs:
            user = User.objects.create_user(
                username=adm_no.lower(),
                email=email,
                password=student_password,
                role=User.Role.STUDENT,
                first_name=name.split()[0],
                last_name=" ".join(name.split()[1:]),
                is_active=(st_status != Student.Status.ARCHIVED),
            )
            students[key] = Student.objects.create(
                user=user,
                admission_number=adm_no,
                department=departments[dept_name],
                name=name,
                mobile=mobile,
                email=email,
                admission_date=adm_date,
                status=st_status,
            )

        # 5. Enrollments, EnrollmentModules, FeeRecords & Multi-Date Payments
        enroll_mod_map = {}

        def enroll_student(
            key,
            student_key,
            course_key,
            package,
            selection_type,
            enrolled_days_ago,
            mod_batch_map,
            discount_amount,
            discount_reason,
            due_in_days,
            payments_spec,
            fee_status="OPEN",
        ):
            student = students[student_key]
            course = courses_by_key[course_key]
            base_fee = package.fee if package else course.standard_fee
            total_fee = max(base_fee - discount_amount, Decimal("0.00"))
            enr = Enrollment.objects.create(
                student=student,
                course=course,
                package=package,
                selection_type=selection_type,
                enrolled_on=today - timedelta(days=enrolled_days_ago),
                agreed_fee=total_fee,
                status=Enrollment.Status.ACTIVE,
            )
            for mod_idx, mod in enumerate(modules_by_course[course_key]):
                b_key = mod_batch_map.get(mod_idx)
                em = EnrollmentModule.objects.create(
                    enrollment=enr,
                    module=mod,
                    batch=batches[b_key] if b_key else None,
                )
                enroll_mod_map[(key, mod_idx)] = em

            fee = FeeRecord.objects.create(
                enrollment=enr,
                total_fee=total_fee,
                discount_amount=discount_amount,
                discount_reason=discount_reason,
                due_date=today + timedelta(days=due_in_days),
                status=fee_status,
            )
            for days_ago, hour, amount, method, ref, remarks in payments_spec:
                paid_dt = timezone.make_aware(
                    datetime.combine(today - timedelta(days=days_ago), time(hour, 15)),
                    now_local.tzinfo,
                )
                Payment.objects.create(
                    fee_record=fee,
                    amount=amount,
                    paid_at=paid_dt,
                    method=method,
                    reference=ref,
                    recorded_by=admin_user,
                    remarks=remarks,
                )
            sync_fee_record_status(fee)
            return enr, fee

        enroll_student(
            key="aditya_pyfs",
            student_key="aditya",
            course_key=("Master Diploma", "Masters in Python Full Stack Development"),
            package=default_pkg_by_course[("Master Diploma", "Masters in Python Full Stack Development")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=22,
            mod_batch_map={3: "b_md_pyfs"},
            discount_amount=Decimal("4000.00"),
            discount_reason="Thane Campus Merit Grant",
            due_in_days=-1,
            payments_spec=[
                (18, 11, Decimal("24000.00"), "BANK", "NEFT-MIT-1101", "Admission tranche"),
                (5, 16, Decimal("20000.00"), "CARD", "VISA-9921", "Balance cleared"),
            ],
        )
        enroll_student(
            key="saloni_pyfs",
            student_key="saloni",
            course_key=("Master Diploma", "Masters in Python Full Stack Development"),
            package=default_pkg_by_course[("Master Diploma", "Masters in Python Full Stack Development")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=20,
            mod_batch_map={3: "b_md_pyfs"},
            discount_amount=Decimal("2000.00"),
            discount_reason="Early Bird Concession",
            due_in_days=12,
            payments_spec=[
                (14, 12, Decimal("25000.00"), "BANK", "UPI-MIT-2204", "First installment"),
            ],
        )
        enroll_student(
            key="saloni_pbi",
            student_key="saloni",
            course_key=("Data Science / IT", "Power BI"),
            package=default_pkg_by_course[("Data Science / IT", "Power BI")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=16,
            mod_batch_map={0: "b_ds_pbi"},
            discount_amount=Decimal("1000.00"),
            discount_reason="Add-on Course Rebate",
            due_in_days=8,
            payments_spec=[
                (10, 14, Decimal("8000.00"), "CASH", "RCPT-MIT-301", "Partial fee"),
            ],
        )
        enroll_student(
            key="omkar_pbi",
            student_key="omkar_v",
            course_key=("Data Science / IT", "Power BI"),
            package=default_pkg_by_course[("Data Science / IT", "Power BI")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=14,
            mod_batch_map={0: "b_ds_pbi"},
            discount_amount=Decimal("0.00"),
            discount_reason="",
            due_in_days=6,
            payments_spec=[
                (9, 15, Decimal("14000.00"), "BANK", "IMPS-MIT-4410", "Paid in full"),
            ],
        )
        enroll_student(
            key="hrishikesh_sw",
            student_key="hrishikesh",
            course_key=("Mechanical", "Solidworks"),
            package=default_pkg_by_course[("Mechanical", "Solidworks")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=20,
            mod_batch_map={0: "b_mech_sw"},
            discount_amount=Decimal("1500.00"),
            discount_reason="Engineering Student Discount",
            due_in_days=5,
            payments_spec=[
                (15, 10, Decimal("10000.00"), "BANK", "UPI-MIT-5102", "Booking installment"),
            ],
        )
        enroll_student(
            key="tanmay_sw",
            student_key="tanmay",
            course_key=("Mechanical", "Solidworks"),
            package=default_pkg_by_course[("Mechanical", "Solidworks")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=19,
            mod_batch_map={0: "b_mech_sw"},
            discount_amount=Decimal("0.00"),
            discount_reason="",
            due_in_days=10,
            payments_spec=[
                (12, 13, Decimal("18000.00"), "CARD", "MC-MIT-6120", "Full payment"),
            ],
        )
        enroll_student(
            key="kshitija_rev",
            student_key="kshitija",
            course_key=("Architectural BIM", "Revit Architecture"),
            package=default_pkg_by_course[("Architectural BIM", "Revit Architecture")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=17,
            mod_batch_map={0: "b_arch_rev"},
            discount_amount=Decimal("2000.00"),
            discount_reason="BIM Workshop Offer",
            due_in_days=9,
            payments_spec=[
                (11, 16, Decimal("12000.00"), "CASH", "RCPT-MIT-715", "Seat confirmation"),
            ],
        )
        enroll_student(
            key="vaishnavi_rev",
            student_key="vaishnavi",
            course_key=("Architectural BIM", "Revit Architecture"),
            package=default_pkg_by_course[("Architectural BIM", "Revit Architecture")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=16,
            mod_batch_map={0: "b_arch_rev"},
            discount_amount=Decimal("20000.00"),
            discount_reason="100% Merit Scholarship Waiver",
            due_in_days=0,
            payments_spec=[],
            fee_status="WAIVED",
        )
        enroll_student(
            key="pratik_staad",
            student_key="pratik",
            course_key=("Civil BIM", "Staad Pro"),
            package=default_pkg_by_course[("Civil BIM", "Staad Pro")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=15,
            mod_batch_map={0: "b_civ_staad"},
            discount_amount=Decimal("0.00"),
            discount_reason="",
            due_in_days=-2,
            payments_spec=[],
        )
        enroll_student(
            key="sayali_int",
            student_key="sayali",
            course_key=("Interior Design", "3Ds Max"),
            package=default_pkg_by_course[("Interior Design", "3Ds Max")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=40,
            mod_batch_map={0: "b_int_max"},
            discount_amount=Decimal("2000.00"),
            discount_reason="Festival Concession",
            due_in_days=-10,
            payments_spec=[
                (35, 11, Decimal("16000.00"), "BANK", "NEFT-MIT-8091", "Full course settlement"),
            ],
        )
        enroll_student(
            key="nikhil_plc",
            student_key="nikhil",
            course_key=("Industrial Automation", "PLC Scada"),
            package=default_pkg_by_course[("Industrial Automation", "PLC Scada")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=13,
            mod_batch_map={0: "b_auto_plc"},
            discount_amount=Decimal("2000.00"),
            discount_reason="Diploma Lab Rebate",
            due_in_days=14,
            payments_spec=[
                (8, 12, Decimal("12000.00"), "OTHER", "DD-MIT-9912", "Initial demand draft"),
            ],
        )
        enroll_student(
            key="ashwini_ps",
            student_key="ashwini",
            course_key=("Graphic Design", "Adobe Photoshop"),
            package=default_pkg_by_course[("Graphic Design", "Adobe Photoshop")],
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=7,
            mod_batch_map={0: "b_gfx_ps"},
            discount_amount=Decimal("1000.00"),
            discount_reason="Creative Track Discount",
            due_in_days=15,
            payments_spec=[
                (4, 15, Decimal("6500.00"), "BANK", "UPI-MIT-9940", "Registration fee"),
            ],
        )

        # 6. ClassSessions & Attendance across departments
        session_defs = [
            # Completed Interior 3ds Max cohort
            ("b_int_max", 40, time(10, 0), time(11, 30), "Poly Modeling Interior Furniture", "manasi", [("sayali_int", 0)]),
            ("b_int_max", 30, time(10, 0), time(11, 30), "Camera Composition & Interior Lighting", "manasi", [("sayali_int", 0)]),
            ("b_int_max", 20, time(10, 0), time(11, 30), "Photorealistic Room Walkthrough", "manasi", [("sayali_int", 0)]),

            # MD-PyFS-Django-Morning
            ("b_md_pyfs", 16, time(9, 30), time(11, 0), "Django Models, Migrations & ORM", "pranjal", [("aditya_pyfs", 3), ("saloni_pyfs", 3)]),
            ("b_md_pyfs", 12, time(9, 30), time(11, 0), "DRF Serializers & Role Permissions", "pranjal", [("aditya_pyfs", 3), ("saloni_pyfs", 3)]),
            ("b_md_pyfs", 8, time(9, 30), time(11, 0), "JWT Auth & API Rate Limiting", "tushar", [("aditya_pyfs", 3), ("saloni_pyfs", 3)]),
            ("b_md_pyfs", 3, time(9, 30), time(11, 0), "Deployment & MySQL Tuning", "pranjal", [("aditya_pyfs", 3), ("saloni_pyfs", 3)]),
            ("b_md_pyfs", 0, time(0, 15), time(23, 45), "Live Full Stack Capstone Review", "pranjal", [("aditya_pyfs", 3), ("saloni_pyfs", 3)]),
            ("b_md_pyfs", -2, time(9, 30), time(11, 0), "Upcoming: CI/CD & Cloud Hosting", "tushar", []),

            # DS-PowerBI-Afternoon
            ("b_ds_pbi", 14, time(14, 0), time(15, 30), "Power Query ETL Transformations", "pranjal", [("saloni_pbi", 0), ("omkar_pbi", 0)]),
            ("b_ds_pbi", 10, time(14, 0), time(15, 30), "Star Schema Data Modeling", "pranjal", [("saloni_pbi", 0), ("omkar_pbi", 0)]),
            ("b_ds_pbi", 6, time(14, 0), time(15, 30), "DAX Time Intelligence Functions", "pranjal", [("saloni_pbi", 0), ("omkar_pbi", 0)]),
            ("b_ds_pbi", 2, time(14, 0), time(15, 30), "Executive KPI Dashboard Design", "pranjal", [("saloni_pbi", 0), ("omkar_pbi", 0)]),
            ("b_ds_pbi", -3, time(14, 0), time(15, 30), "Upcoming: Row-Level Security & Publishing", "pranjal", []),

            # MECH-SolidWorks-Morning
            ("b_mech_sw", 16, time(10, 0), time(11, 30), "Parametric Sketch Relations & Extrudes", "nitin", [("hrishikesh_sw", 0), ("tanmay_sw", 0)]),
            ("b_mech_sw", 12, time(10, 0), time(11, 30), "Revolved Features & Pattern Tools", "nitin", [("hrishikesh_sw", 0), ("tanmay_sw", 0)]),
            ("b_mech_sw", 7, time(10, 0), time(11, 30), "Sheet Metal Bends & Forming", "nitin", [("hrishikesh_sw", 0), ("tanmay_sw", 0)]),
            ("b_mech_sw", 3, time(10, 0), time(11, 30), "Industrial Assembly Mates & BOM", "nitin", [("hrishikesh_sw", 0), ("tanmay_sw", 0)]),
            ("b_mech_sw", -2, time(10, 0), time(11, 30), "Upcoming: Exploded Views & Production Drawings", "nitin", []),

            # ARCH-RevitBIM-Midday
            ("b_arch_rev", 14, time(12, 0), time(13, 30), "Levels, Grids & Architectural Walls", "pallavi", [("kshitija_rev", 0), ("vaishnavi_rev", 0)]),
            ("b_arch_rev", 8, time(12, 0), time(13, 30), "Curtain Walls, Stairs & Railings", "pallavi", [("kshitija_rev", 0), ("vaishnavi_rev", 0)]),
            ("b_arch_rev", 4, time(12, 0), time(13, 30), "Parametric BIM Families & Schedules", "pallavi", [("kshitija_rev", 0), ("vaishnavi_rev", 0)]),
            ("b_arch_rev", 0, time(12, 0), time(13, 30), "BIM Sheet Sets & Walkthrough Render", "pallavi", [("kshitija_rev", 0), ("vaishnavi_rev", 0)]),

            # CIV-STAADPro-Evening
            ("b_civ_staad", 12, time(17, 0), time(18, 30), "RCC Building Geometry & Node Grids", "saurabh", [("pratik_staad", 0)]),
            ("b_civ_staad", 7, time(17, 0), time(18, 30), "Dead, Live & Wind Load Combinations", "saurabh", [("pratik_staad", 0)]),
            ("b_civ_staad", 2, time(17, 0), time(18, 30), "IS 456 Concrete Beam & Column Design", "saurabh", [("pratik_staad", 0)]),

            # AUTO-PLC-Scada-Batch
            ("b_auto_plc", 10, time(15, 0), time(16, 30), "PLC I/O Addressing & Ladder Logic", "onkar", [("nikhil_plc", 0)]),
            ("b_auto_plc", 6, time(15, 0), time(16, 30), "Timers, Counters & Motor Interlocks", "onkar", [("nikhil_plc", 0)]),
            ("b_auto_plc", 2, time(15, 0), time(16, 30), "SCADA Tag Database & Alarm Trends", "onkar", [("nikhil_plc", 0)]),
        ]

        patterns = {
            "aditya_pyfs": ["PRESENT", "PRESENT", "LATE", "PRESENT", "PRESENT"],
            "saloni_pyfs": ["PRESENT", "LATE", "PRESENT", "PRESENT", "ABSENT"],
            "saloni_pbi": ["PRESENT", "PRESENT", "LEAVE", "PRESENT"],
            "omkar_pbi": ["PRESENT", "PRESENT", "PRESENT", "LATE"],
            "hrishikesh_sw": ["PRESENT", "ABSENT", "PRESENT", "LATE"],
            "tanmay_sw": ["PRESENT", "PRESENT", "PRESENT", "PRESENT"],
            "kshitija_rev": ["PRESENT", "LATE", "PRESENT", "PRESENT"],
            "vaishnavi_rev": ["PRESENT", "PRESENT", "ABSENT", "PRESENT"],
            "pratik_staad": ["ABSENT", "LATE", "ABSENT"],
            "sayali_int": ["PRESENT", "PRESENT", "PRESENT"],
            "nikhil_plc": ["PRESENT", "LEAVE", "PRESENT"],
        }
        seq_counter = {k: 0 for k in patterns}

        sessions_created = 0
        attendance_created = 0
        for batch_key, days_ago, start_t, end_t, topic, fac_key, targets in session_defs:
            ses_date = today - timedelta(days=days_ago)
            creator_user = faculty[fac_key].user
            session = ClassSession.objects.create(
                batch=batches[batch_key],
                date=ses_date,
                starts_at=start_t,
                ends_at=end_t,
                topic=topic,
                notes=f"Milestone Institute practical session for {batches[batch_key].name}.",
                remarks="Completed on schedule." if days_ago > 0 else ("Today's live session." if days_ago == 0 else ""),
                created_by=creator_user,
            )
            sessions_created += 1

            ses_start_dt = timezone.make_aware(datetime.combine(ses_date, start_t), now_local.tzinfo)
            if days_ago < 0 or (days_ago == 0 and now_local < ses_start_dt):
                continue

            for enr_key, mod_idx in targets:
                em = enroll_mod_map[(enr_key, mod_idx)]
                pat = patterns[enr_key]
                idx = seq_counter[enr_key]
                seq_counter[enr_key] += 1
                att_status = pat[idx % len(pat)]
                remark = {
                    "LATE": "Joined 10 mins after start",
                    "LEAVE": "Prior leave approved",
                    "ABSENT": "Unexcused absence",
                }.get(att_status, "")
                Attendance.objects.create(
                    session=session,
                    enrollment_module=em,
                    status=att_status,
                    marked_by=creator_user,
                    remarks=remark,
                )
                attendance_created += 1

        # 6. Seed Institute Notices & Events, Pre-Admission Enquiries, Syllabus, Faculty Tasks & Reports, Assessments & Leave Requests
        announcements_created = 0
        for ann_spec in [
            (
                "Annual Tech & CAD Portfolio Expo",
                "Students from Master Diploma, BIM, and Mechanical batches will present capstone projects in Lab 2.",
                "EVENT",
                "ALL",
                today + timedelta(days=10),
                True,
                None,
            ),
            (
                "Monthly Practical Assessment Week",
                "Module-end hands-on practical exams begin next Monday. Ensure 75%+ attendance and clear pending fee dues.",
                "NOTICE",
                "STUDENTS",
                today + timedelta(days=5),
                True,
                None,
            ),
            (
                "Faculty Curriculum Calibration Sync",
                "All batch mentors are requested to update weekly syllabus topic completion before Friday 5 PM.",
                "NOTICE",
                "FACULTY",
                today + timedelta(days=2),
                False,
                None,
            ),
        ]:
            Announcement.objects.create(
                title=ann_spec[0],
                message=ann_spec[1],
                kind=ann_spec[2],
                audience=ann_spec[3],
                event_date=ann_spec[4],
                is_pinned=ann_spec[5],
                batch=ann_spec[6],
                created_by=admin_user,
            )
            announcements_created += 1

        enquiries_created = 0
        staff_counselor = managing_staff[0].user if managing_staff else admin_user
        for enq_spec in [
            ("Rutuja Sawant", "+91 98230 11201", "rutuja.lead@example.com", "Master Diploma", "Masters In Data Analysis and Data Science with AI", "FOLLOW_UP", "Website", today + timedelta(days=2), "Interested in weekend batch options.", None),
            ("Sanket Joshi", "+91 98230 11202", "sanket.lead@example.com", "Mechanical", "Solidworks", "CONTACTED", "Walk-in", today + timedelta(days=1), "Attended demo session; reviewing fee installment plan.", None),
            ("Megha Patil", "+91 98230 11203", "megha.lead@example.com", "Architectural BIM", "Revit Architecture", "NEW", "Referral", today + timedelta(days=3), "Referred by alumni Kshitija Sawant.", None),
            ("Omkar Vichare", "+91 98190 50110", "omkar.vichare@student-mit.test", "Data Science / IT", "Power BI", "CONVERTED", "Walk-in", None, "Admitted into Power BI batch.", students["omkar_v"]),
        ]:
            Enquiry.objects.create(
                name=enq_spec[0],
                phone=enq_spec[1],
                email=enq_spec[2],
                department=departments[enq_spec[3]],
                course=courses_by_key[(enq_spec[3], enq_spec[4])],
                status=enq_spec[5],
                source=enq_spec[6],
                follow_up_date=enq_spec[7],
                notes=enq_spec[8],
                converted_student=enq_spec[9],
                assigned_to=staff_counselor,
                created_by=staff_counselor,
            )
            enquiries_created += 1

        syllabus_topic_specs = [
            (("Data Science / IT", "Power BI"), 0, "Power Query ETL & Data Profiling", 1, -4, "DS-PowerBI-Afternoon", True),
            (("Data Science / IT", "Power BI"), 0, "Star Schema & DAX Measures", 2, 3, "DS-PowerBI-Afternoon", False),
            (("Master Diploma", "Masters in Python Full Stack Development"), 3, "Django Models, Migrations & ORM", 1, -6, "MD-PyFS-Django-Morning", True),
            (("Master Diploma", "Masters in Python Full Stack Development"), 3, "DRF Serializers & Role Permissions", 2, 4, "MD-PyFS-Django-Morning", False),
            (("Mechanical", "Solidworks"), 0, "Parametric 2D Sketching & Constraints", 1, -5, "MECH-SolidWorks-Morning", True),
        ]
        for c_key, _mod_idx, topic_title, seq, planned_offset, batch_key_name, done in syllabus_topic_specs:
            course = courses_by_key[c_key]
            topic = SyllabusTopic.objects.create(
                course=course,
                title=topic_title,
                position=seq,
                planned_date=today + timedelta(days=planned_offset),
            )
            batch_obj = next((b for b in batches.values() if b.name == batch_key_name), None)
            if batch_obj:
                SyllabusProgress.objects.create(
                    batch=batch_obj,
                    topic=topic,
                    completed=done,
                    completed_at=now_local - timedelta(days=2) if done else None,
                    updated_by=admin_user,
                )

        FacultyTask.objects.create(
            faculty=faculty["pranjal"],
            batch=batches["b_ds_pbi"],
            title="Publish Power BI DAX Practice Workbook",
            details="Upload 10 scenario-based DAX case studies for afternoon batch review.",
            due_date=today + timedelta(days=3),
            status="IN_PROGRESS",
        )
        FacultyTask.objects.create(
            faculty=faculty["nitin"],
            batch=batches["b_mech_sw"],
            title="Evaluate Sheet Metal Capstone Drawings",
            details="Grade student assembly drawings and share corrective notes.",
            due_date=today + timedelta(days=4),
            status="OPEN",
        )
        FacultyReport.objects.create(
            faculty=faculty["pranjal"],
            batch=batches["b_ds_pbi"],
            period_start=today - timedelta(days=7),
            period_end=today - timedelta(days=1),
            details="Completed Power Query transformations and started DAX time-intelligence functions.",
            status="SUBMITTED",
            admin_remarks="",
        )

        assessments_created = 0
        assess_pbi = Assessment.objects.create(
            course=courses_by_key[("Data Science / IT", "Power BI")],
            module=get_mod("Data Science / IT", "Power BI", 0),
            batch=batches["b_ds_pbi"],
            title="Power BI & DAX Practical Test",
            kind="FINAL_EXAM",
            max_marks=Decimal("100.00"),
            passing_marks=Decimal("40.00"),
            held_on=today - timedelta(days=3),
            created_by=faculty["pranjal"].user,
        )
        assessments_created += 1
        AssessmentScore.objects.create(
            assessment=assess_pbi,
            student=students["omkar_v"],
            marks_obtained=Decimal("88.00"),
            remarks="Clean star-schema model and KPI cards.",
            graded_by=faculty["pranjal"].user,
        )
        AssessmentScore.objects.create(
            assessment=assess_pbi,
            student=students["saloni"],
            marks_obtained=Decimal("76.00"),
            remarks="Good DAX measures; refine tooltip page.",
            graded_by=faculty["pranjal"].user,
        )

        assess_sw = Assessment.objects.create(
            course=courses_by_key[("Mechanical", "Solidworks")],
            module=get_mod("Mechanical", "Solidworks", 0),
            batch=batches["b_mech_sw"],
            title="SolidWorks Assembly Modeling Exam",
            kind="PROJECT",
            max_marks=Decimal("100.00"),
            passing_marks=Decimal("40.00"),
            held_on=today - timedelta(days=4),
            created_by=faculty["nitin"].user,
        )
        assessments_created += 1
        AssessmentScore.objects.create(
            assessment=assess_sw,
            student=students["tanmay"],
            marks_obtained=Decimal("91.00"),
            remarks="Zero interference mates and full BOM drafting.",
            graded_by=faculty["nitin"].user,
        )

        LeaveRequest.objects.create(
            requester=students["saloni"].user,
            student=students["saloni"],
            batch=batches["b_ds_pbi"],
            start_date=today + timedelta(days=1),
            end_date=today + timedelta(days=2),
            reason="University semester exam scheduled in morning slot.",
            status="PENDING",
        )
        LeaveRequest.objects.create(
            requester=faculty["saurabh"].user,
            faculty=faculty["saurabh"],
            batch=batches["b_civ_staad"],
            start_date=today - timedelta(days=2),
            end_date=today - timedelta(days=2),
            reason="Site structural inspection visit.",
            status="APPROVED",
            reviewed_by=admin_user,
            reviewed_at=now_local - timedelta(days=3),
            review_notes="Approved; coordinate reschedule session.",
        )

        StatusHistory.objects.create(
            student=students["rohit_arch"],
            previous_status="ACTIVE",
            new_status="ARCHIVED",
            reason="Course track deferred by student; admission number reserved.",
            changed_by=admin_user,
        )
        StatusHistory.objects.create(
            student=students["aditya"],
            previous_status="",
            new_status="ACTIVE",
            reason="Admitted into Master Diploma (Python Full Stack Development).",
            changed_by=staff_counselor,
        )

        AuditLog.objects.create(
            actor=admin_user,
            action="RESET_AND_SEED_MILESTONE_CATALOG",
            object_type="System",
            object_id="seed_demo_data",
            description={
                "source": "https://milestone.ac.in/",
                "seeded_at": now_local.isoformat(),
                "departments": len(departments),
                "courses": len(courses_by_key),
                "managing_staff": len(managing_staff),
                "faculty": len(faculty),
                "students": len(students),
            },
        )

        return {
            "departments": len(departments),
            "courses": len(courses_by_key),
            "modules": modules_created,
            "packages": packages_created,
            "managing_staff": len(managing_staff),
            "faculty": len(faculty),
            "students": len(students),
            "batches": len(batches),
            "sessions": sessions_created,
            "attendance": attendance_created,
            "payments": Payment.objects.count(),
            "announcements": announcements_created,
            "enquiries": enquiries_created,
            "assessments": assessments_created,
        }
