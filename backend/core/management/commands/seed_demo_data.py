from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from core.models import (
    Attendance,
    AuditLog,
    Batch,
    ClassSession,
    Course,
    CourseModule,
    CourseModulePackage,
    Department,
    Enrollment,
    EnrollmentModule,
    Faculty,
    FacultyReport,
    FacultyTask,
    FeeRecord,
    Payment,
    StatusHistory,
    Student,
    SyllabusProgress,
    SyllabusTopic,
)
from core.serializers import sync_fee_record_status


class Command(BaseCommand):
    help = "Wipe all non-admin data and seed realistic demo data for MIT Student ERP."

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
            seeded_counts = self._seed_demo_dataset(
                User=User,
                admin_user=admin_user,
                student_password=options["student_password"],
                faculty_password=options["faculty_password"],
            )

        cache.clear()

        self.stdout.write(
            self.style.SUCCESS(
                "Reset & seed complete. Preserved admin user(s): "
                f"{User.objects.filter(admin_filter).count()} | "
                f"Removed records: {sum(deleted_counts.values())} | "
                f"Seeded: {seeded_counts['students']} students, "
                f"{seeded_counts['faculty']} faculty, "
                f"{seeded_counts['courses']} courses, "
                f"{seeded_counts['batches']} batches, "
                f"{seeded_counts['sessions']} sessions, "
                f"{seeded_counts['attendance']} attendance rows, "
                f"{seeded_counts['payments']} payments."
            )
        )

    def _wipe_non_admin_data(self, User, admin_filter):
        """Delete all operational records and non-admin accounts in FK-safe order."""
        models_in_order = [
            AuditLog,
            StatusHistory,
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
            Department,
        ]
        counts = {}
        for model in models_in_order:
            deleted, _ = model.objects.all().delete()
            counts[model.__name__] = deleted
        user_deleted, _ = User.objects.exclude(admin_filter).delete()
        counts["NonAdminUser"] = user_deleted
        return counts

    def _seed_demo_dataset(self, User, admin_user, student_password, faculty_password):
        now_local = timezone.localtime(timezone.now())
        today = now_local.date()

        # 1. Departments
        departments = {}
        dept_specs = [
            ("Full Stack Engineering", "Modern web applications, REST APIs, and distributed cloud systems."),
            ("Data Science & AI", "Applied Python analytics, statistical modeling, and machine learning."),
            ("Cybersecurity & Cloud", "Network defense, ethical hacking, and cloud security architecture."),
            ("UI/UX & Product Design", "User research, design systems, and interactive product prototyping."),
        ]
        for name, desc in dept_specs:
            departments[name] = Department.objects.create(name=name, description=desc, is_active=True)

        # 2. Faculty + Accounts
        faculty = {}
        faculty_specs = [
            ("arjun", "arjun.menon", "Arjun Menon", "arjun.menon@mit-erp.edu", "+91 98450 22101", "Full Stack Engineering"),
            ("meera", "meera.iyer", "Meera Iyer", "meera.iyer@mit-erp.edu", "+91 98450 22102", "Full Stack Engineering"),
            ("kavita", "kavita.rao", "Dr. Kavita Rao", "kavita.rao@mit-erp.edu", "+91 98450 22103", "Data Science & AI"),
            ("sneha", "sneha.kulkarni", "Sneha Kulkarni", "sneha.kulkarni@mit-erp.edu", "+91 98450 22104", "Cybersecurity & Cloud"),
            ("rohan", "rohan.deshmukh", "Rohan Deshmukh", "rohan.deshmukh@mit-erp.edu", "+91 98450 22105", "UI/UX & Product Design"),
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

        # 3. Courses & Modules
        fs_course = Course.objects.create(
            name="Full Stack Web Development",
            department=departments["Full Stack Engineering"],
            description="End-to-end engineering with React, Django REST Framework, and relational databases.",
            duration_months=6,
            standard_fee=Decimal("42000.00"),
            is_active=True,
        )
        ts_course = Course.objects.create(
            name="TypeScript & Cloud Microservices",
            department=departments["Full Stack Engineering"],
            description="Production TypeScript services, Docker containers, and Kubernetes deployments.",
            duration_months=4,
            standard_fee=Decimal("32000.00"),
            is_active=True,
        )
        ds_course = Course.objects.create(
            name="Applied Data Science & ML",
            department=departments["Data Science & AI"],
            description="Statistics, scikit-learn pipelines, deep neural networks, and GenAI apps.",
            duration_months=6,
            standard_fee=Decimal("48000.00"),
            is_active=True,
        )
        cy_course = Course.objects.create(
            name="Network Security & Ethical Hacking",
            department=departments["Cybersecurity & Cloud"],
            description="Defensive hardening, vulnerability assessment, and penetration testing.",
            duration_months=5,
            standard_fee=Decimal("38000.00"),
            is_active=True,
        )
        ux_course = Course.objects.create(
            name="Product Design & Figma Systems",
            department=departments["UI/UX & Product Design"],
            description="Research workflows, accessibility, and scalable Figma component libraries.",
            duration_months=3,
            standard_fee=Decimal("26000.00"),
            is_active=True,
        )

        modules = {
            "fs_react": CourseModule.objects.create(course=fs_course, name="React & Modern UI", position=1),
            "fs_django": CourseModule.objects.create(course=fs_course, name="Django & REST APIs", position=2),
            "fs_db": CourseModule.objects.create(course=fs_course, name="Database Architecture", position=3),
            "ts_core": CourseModule.objects.create(course=ts_course, name="TypeScript Patterns", position=1),
            "ts_k8s": CourseModule.objects.create(course=ts_course, name="Docker & Kubernetes", position=2),
            "ds_py": CourseModule.objects.create(course=ds_course, name="Python & Statistics", position=1),
            "ds_ml": CourseModule.objects.create(course=ds_course, name="Supervised ML", position=2),
            "ds_dl": CourseModule.objects.create(course=ds_course, name="Deep Learning & GenAI", position=3),
            "cy_net": CourseModule.objects.create(course=cy_course, name="Network Defense", position=1),
            "cy_pentest": CourseModule.objects.create(course=cy_course, name="Penetration Testing", position=2),
            "ux_res": CourseModule.objects.create(course=ux_course, name="UX Research & Wireframes", position=1),
            "ux_figma": CourseModule.objects.create(course=ux_course, name="Design Systems in Figma", position=2),
        }

        # 4. Module Packages (default + customized + multi-course bundle)
        def make_pkg(course, name, fee, is_default, mod_keys, extra_courses=None):
            pkg = CourseModulePackage.objects.create(course=course, name=name, fee=fee, is_default=is_default)
            pkg.courses.set(extra_courses or [course])
            pkg.modules.set([modules[k] for k in mod_keys])
            return pkg

        pkg_fs_default = make_pkg(fs_course, "Full Stack Standard Track", Decimal("42000.00"), True, ["fs_react", "fs_django", "fs_db"])
        pkg_fs_backend = make_pkg(fs_course, "Backend & APIs Accelerator", Decimal("28000.00"), False, ["fs_django", "fs_db"])
        pkg_ts_default = make_pkg(ts_course, "Microservices Core", Decimal("32000.00"), True, ["ts_core", "ts_k8s"])
        pkg_ds_default = make_pkg(ds_course, "Complete Data Science", Decimal("48000.00"), True, ["ds_py", "ds_ml", "ds_dl"])
        pkg_ds_combo = make_pkg(
            ds_course,
            "AI + MLOps Dual Track",
            Decimal("64000.00"),
            False,
            ["ds_py", "ds_dl", "ts_k8s"],
            extra_courses=[ds_course, ts_course],
        )
        pkg_cy_default = make_pkg(cy_course, "Cyber Defense Track", Decimal("38000.00"), True, ["cy_net", "cy_pentest"])
        pkg_ux_default = make_pkg(ux_course, "Product Design Studio", Decimal("26000.00"), True, ["ux_res", "ux_figma"])

        # 5. Batches (Note: empty schedule keeps auto-sync from inventing filler sessions over curated topics)
        batches = {}
        batch_specs = [
            ("b_fs_react", fs_course, modules["fs_react"], "FS-React-Morning", today - timedelta(days=20), today + timedelta(days=30), Batch.Status.ACTIVE, ["arjun", "meera"]),
            ("b_fs_django", fs_course, modules["fs_django"], "FS-Django-Midday", today - timedelta(days=18), today + timedelta(days=35), Batch.Status.ACTIVE, ["arjun"]),
            ("b_fs_db_done", fs_course, modules["fs_db"], "FS-DB-Completed", today - timedelta(days=52), today - timedelta(days=10), Batch.Status.COMPLETED, ["meera"]),
            ("b_ds_py", ds_course, modules["ds_py"], "DS-Python-Afternoon", today - timedelta(days=19), today + timedelta(days=40), Batch.Status.ACTIVE, ["kavita"]),
            ("b_ds_ml", ds_course, modules["ds_ml"], "DS-ML-Evening", today - timedelta(days=14), today + timedelta(days=45), Batch.Status.ACTIVE, ["kavita"]),
            ("b_cy_net", cy_course, modules["cy_net"], "CY-NetSec-Cohort", today - timedelta(days=16), today + timedelta(days=35), Batch.Status.ACTIVE, ["sneha"]),
            ("b_ux_figma", ux_course, modules["ux_figma"], "UX-Figma-Studio", today - timedelta(days=12), today + timedelta(days=30), Batch.Status.ACTIVE, ["rohan"]),
            ("b_ts_k8s_plan", ts_course, modules["ts_k8s"], "TS-K8s-Upcoming", today + timedelta(days=7), today + timedelta(days=60), Batch.Status.PLANNED, ["meera"]),
        ]
        for key, course, module, name, start_d, end_d, status_val, fac_keys in batch_specs:
            batch = Batch.objects.create(
                course=course,
                module=module,
                name=name,
                start_date=start_d,
                end_date=end_d,
                schedule=[],
                status=status_val,
            )
            batch.faculty.set([faculty[fk] for fk in fac_keys])
            batches[key] = batch

        # 6. Students + Accounts (10 Active + 1 Archived)
        students = {}
        student_specs = [
            ("aarav", "MIT-2026-001", "Aarav Sharma", "aarav.sharma@student.mit-erp.edu", "+91 99001 10001", "Full Stack Engineering", today - timedelta(days=24), Student.Status.ACTIVE),
            ("priya", "MIT-2026-002", "Priya Verma", "priya.verma@student.mit-erp.edu", "+91 99001 10002", "Full Stack Engineering", today - timedelta(days=22), Student.Status.ACTIVE),
            ("vikram", "MIT-2026-003", "Vikram Joshi", "vikram.joshi@student.mit-erp.edu", "+91 99001 10003", "Full Stack Engineering", today - timedelta(days=21), Student.Status.ACTIVE),
            ("ananya", "MIT-2026-004", "Ananya Nair", "ananya.nair@student.mit-erp.edu", "+91 99001 10004", "Data Science & AI", today - timedelta(days=23), Student.Status.ACTIVE),
            ("kabir", "MIT-2026-005", "Kabir Malhotra", "kabir.malhotra@student.mit-erp.edu", "+91 99001 10005", "Data Science & AI", today - timedelta(days=19), Student.Status.ACTIVE),
            ("riya", "MIT-2026-006", "Riya Chatterjee", "riya.chatterjee@student.mit-erp.edu", "+91 99001 10006", "Cybersecurity & Cloud", today - timedelta(days=18), Student.Status.ACTIVE),
            ("siddharth", "MIT-2026-007", "Siddharth Rao", "siddharth.rao@student.mit-erp.edu", "+91 99001 10007", "Cybersecurity & Cloud", today - timedelta(days=17), Student.Status.ACTIVE),
            ("neha", "MIT-2026-008", "Neha Kapoor", "neha.kapoor@student.mit-erp.edu", "+91 99001 10008", "UI/UX & Product Design", today - timedelta(days=15), Student.Status.ACTIVE),
            ("devansh", "MIT-2026-009", "Devansh Patel", "devansh.patel@student.mit-erp.edu", "+91 99001 10009", "UI/UX & Product Design", today - timedelta(days=14), Student.Status.ACTIVE),
            ("ishita", "MIT-2026-010", "Ishita Bose", "ishita.bose@student.mit-erp.edu", "+91 99001 10010", "Data Science & AI", today - timedelta(days=3), Student.Status.ACTIVE),
            ("karan_arch", "MIT-2026-011", "Karan Gill", "karan.gill@student.mit-erp.edu", "+91 99001 10011", "Cybersecurity & Cloud", today - timedelta(days=60), Student.Status.ARCHIVED),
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

        # 7. Enrollments, EnrollmentModules, FeeRecords & Multi-Date Payments
        enroll_mod_map = {}

        def enroll_student(
            key,
            student_key,
            course,
            package,
            selection_type,
            enrolled_days_ago,
            module_batch_pairs,
            base_fee,
            discount_amount,
            discount_reason,
            due_in_days,
            payments_spec,
            fee_status="OPEN",
        ):
            student = students[student_key]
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
            for mod_key, batch_key in module_batch_pairs:
                em = EnrollmentModule.objects.create(
                    enrollment=enr,
                    module=modules[mod_key],
                    batch=batches[batch_key] if batch_key else None,
                )
                enroll_mod_map[(key, mod_key)] = em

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
                    datetime.combine(today - timedelta(days=days_ago), time(hour, 30)),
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
            key="aarav_fs",
            student_key="aarav",
            course=fs_course,
            package=pkg_fs_backend,
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=22,
            module_batch_pairs=[("fs_django", "b_fs_django"), ("fs_db", "b_fs_db_done")],
            base_fee=Decimal("28000.00"),
            discount_amount=Decimal("3000.00"),
            discount_reason="Early Bird Scholarship",
            due_in_days=-2,
            payments_spec=[
                (18, 11, Decimal("15000.00"), "BANK", "NEFT-2026-8812", "First installment verified"),
                (6, 15, Decimal("10000.00"), "CARD", "VISA-4419", "Final balance cleared"),
            ],
        )
        enroll_student(
            key="aarav_ts",
            student_key="aarav",
            course=ts_course,
            package=pkg_ts_default,
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=10,
            module_batch_pairs=[("ts_core", None), ("ts_k8s", "b_ts_k8s_plan")],
            base_fee=Decimal("32000.00"),
            discount_amount=Decimal("2000.00"),
            discount_reason="Dual Course Merit Rebate",
            due_in_days=14,
            payments_spec=[
                (4, 12, Decimal("12000.00"), "BANK", "UPI-992104", "Booking tranche"),
            ],
        )
        enroll_student(
            key="priya_fs",
            student_key="priya",
            course=fs_course,
            package=pkg_fs_default,
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=20,
            module_batch_pairs=[("fs_react", "b_fs_react"), ("fs_django", "b_fs_django"), ("fs_db", "b_fs_db_done")],
            base_fee=Decimal("42000.00"),
            discount_amount=Decimal("4000.00"),
            discount_reason="Alumni Referral Grant",
            due_in_days=10,
            payments_spec=[
                (15, 10, Decimal("18000.00"), "CASH", "RCPT-1041", "Admission counter payment"),
                (2, 16, Decimal("8000.00"), "BANK", "IMPS-77431", "Second installment"),
            ],
        )
        enroll_student(
            key="vikram_fs",
            student_key="vikram",
            course=fs_course,
            package=pkg_fs_default,
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=19,
            module_batch_pairs=[("fs_react", "b_fs_react"), ("fs_django", "b_fs_django"), ("fs_db", None)],
            base_fee=Decimal("42000.00"),
            discount_amount=Decimal("0.00"),
            discount_reason="",
            due_in_days=5,
            payments_spec=[],
        )
        enroll_student(
            key="ananya_ds",
            student_key="ananya",
            course=ds_course,
            package=pkg_ds_default,
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=21,
            module_batch_pairs=[("ds_py", "b_ds_py"), ("ds_ml", "b_ds_ml"), ("ds_dl", None)],
            base_fee=Decimal("48000.00"),
            discount_amount=Decimal("6000.00"),
            discount_reason="Women in AI Fellowship",
            due_in_days=-1,
            payments_spec=[
                (20, 11, Decimal("15000.00"), "BANK", "NEFT-5501", "Tranche 1"),
                (10, 14, Decimal("15000.00"), "CARD", "MC-8820", "Tranche 2"),
                (1, 17, Decimal("12000.00"), "BANK", "UPI-61820", "Final tranche"),
            ],
        )
        enroll_student(
            key="kabir_ds",
            student_key="kabir",
            course=ds_course,
            package=pkg_ds_combo,
            selection_type=Enrollment.SelectionType.CUSTOM,
            enrolled_days_ago=17,
            module_batch_pairs=[("ds_py", "b_ds_py"), ("ds_ml", "b_ds_ml"), ("ts_k8s", "b_ts_k8s_plan")],
            base_fee=Decimal("64000.00"),
            discount_amount=Decimal("4000.00"),
            discount_reason="Founder Week Offer",
            due_in_days=12,
            payments_spec=[
                (12, 13, Decimal("25000.00"), "CARD", "AMEX-3109", "Initial tuition deposit"),
                (3, 11, Decimal("10000.00"), "CASH", "RCPT-1088", "Partial counter receipt"),
            ],
        )
        enroll_student(
            key="riya_cy",
            student_key="riya",
            course=cy_course,
            package=pkg_cy_default,
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=16,
            module_batch_pairs=[("cy_net", "b_cy_net"), ("cy_pentest", None)],
            base_fee=Decimal("38000.00"),
            discount_amount=Decimal("38000.00"),
            discount_reason="100% Dean Merit Waiver",
            due_in_days=0,
            payments_spec=[],
            fee_status="WAIVED",
        )
        enroll_student(
            key="siddharth_cy",
            student_key="siddharth",
            course=cy_course,
            package=pkg_cy_default,
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=15,
            module_batch_pairs=[("cy_net", "b_cy_net"), ("cy_pentest", None)],
            base_fee=Decimal("38000.00"),
            discount_amount=Decimal("3000.00"),
            discount_reason="Academic Excellence Discount",
            due_in_days=9,
            payments_spec=[
                (9, 15, Decimal("20000.00"), "BANK", "NEFT-9134", "First semester fee"),
            ],
        )
        enroll_student(
            key="neha_ux",
            student_key="neha",
            course=ux_course,
            package=pkg_ux_default,
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=14,
            module_batch_pairs=[("ux_res", None), ("ux_figma", "b_ux_figma")],
            base_fee=Decimal("26000.00"),
            discount_amount=Decimal("0.00"),
            discount_reason="",
            due_in_days=-3,
            payments_spec=[
                (11, 10, Decimal("16000.00"), "CASH", "RCPT-1064", "Studio seat confirmation"),
                (5, 16, Decimal("10000.00"), "CARD", "VISA-7204", "Cleared full studio fee"),
            ],
        )
        enroll_student(
            key="devansh_ux",
            student_key="devansh",
            course=ux_course,
            package=pkg_ux_default,
            selection_type=Enrollment.SelectionType.FIXED,
            enrolled_days_ago=13,
            module_batch_pairs=[("ux_res", None), ("ux_figma", "b_ux_figma")],
            base_fee=Decimal("26000.00"),
            discount_amount=Decimal("2000.00"),
            discount_reason="Portfolio Grant",
            due_in_days=7,
            payments_spec=[
                (7, 14, Decimal("10000.00"), "OTHER", "DD-44210", "Demand draft deposit"),
            ],
        )

        # 8. ClassSessions & Attendance (Past 18 days + Today + Upcoming planned)
        # Ensure multiple batches share calendar days for rich multi-batch calendar popovers and stacked report charts.
        session_defs = [
            # Completed DB batch (historical sessions)
            ("b_fs_db_done", 45, time(10, 0), time(11, 30), "Relational Modeling & Normalization", "arjun", [("aarav_fs", "fs_db"), ("priya_fs", "fs_db")]),
            ("b_fs_db_done", 38, time(10, 0), time(11, 30), "InnoDB Indexes & Query Plans", "meera", [("aarav_fs", "fs_db"), ("priya_fs", "fs_db")]),
            ("b_fs_db_done", 28, time(10, 0), time(11, 30), "Transactions & Locking", "meera", [("aarav_fs", "fs_db"), ("priya_fs", "fs_db")]),
            ("b_fs_db_done", 18, time(10, 0), time(11, 30), "Zero-Downtime Migrations Review", "meera", [("aarav_fs", "fs_db"), ("priya_fs", "fs_db")]),

            # FS-React-Morning
            ("b_fs_react", 18, time(9, 0), time(10, 30), "Component Composition & Hooks", "arjun", [("priya_fs", "fs_react"), ("vikram_fs", "fs_react")]),
            ("b_fs_react", 14, time(9, 0), time(10, 30), "State Management & Context", "arjun", [("priya_fs", "fs_react"), ("vikram_fs", "fs_react")]),
            ("b_fs_react", 10, time(9, 0), time(10, 30), "Async Forms & Optimistic UI", "meera", [("priya_fs", "fs_react"), ("vikram_fs", "fs_react")]),
            ("b_fs_react", 6, time(9, 0), time(10, 30), "Routing, Code Splitting & Charts", "arjun", [("priya_fs", "fs_react"), ("vikram_fs", "fs_react")]),
            ("b_fs_react", 2, time(9, 0), time(10, 30), "Accessible Data Tables & Modals", "meera", [("priya_fs", "fs_react"), ("vikram_fs", "fs_react")]),
            ("b_fs_react", 0, time(0, 15), time(23, 45), "Live React Performance Clinic", "arjun", [("priya_fs", "fs_react"), ("vikram_fs", "fs_react")]),
            ("b_fs_react", -2, time(9, 0), time(10, 30), "Upcoming: Automated UI Testing", "arjun", []),

            # FS-Django-Midday
            ("b_fs_django", 16, time(11, 30), time(13, 0), "ORM QuerySets & Prefetching", "arjun", [("aarav_fs", "fs_django"), ("priya_fs", "fs_django"), ("vikram_fs", "fs_django")]),
            ("b_fs_django", 12, time(11, 30), time(13, 0), "DRF Serializers & Validation", "arjun", [("aarav_fs", "fs_django"), ("priya_fs", "fs_django"), ("vikram_fs", "fs_django")]),
            ("b_fs_django", 8, time(11, 30), time(13, 0), "Permissions, JWT & Throttling", "arjun", [("aarav_fs", "fs_django"), ("priya_fs", "fs_django"), ("vikram_fs", "fs_django")]),
            ("b_fs_django", 4, time(11, 30), time(13, 0), "Atomic Fee & Payment Ledgers", "arjun", [("aarav_fs", "fs_django"), ("priya_fs", "fs_django"), ("vikram_fs", "fs_django")]),
            ("b_fs_django", 0, time(11, 30), time(13, 0), "API Caching & OpenAPI Schema", "arjun", [("aarav_fs", "fs_django"), ("priya_fs", "fs_django"), ("vikram_fs", "fs_django")]),
            ("b_fs_django", -3, time(11, 30), time(13, 0), "Upcoming: Production Deployment", "arjun", []),

            # DS-Python-Afternoon
            ("b_ds_py", 18, time(14, 0), time(15, 30), "Vectorized NumPy & Pandas", "kavita", [("ananya_ds", "ds_py"), ("kabir_ds", "ds_py")]),
            ("b_ds_py", 14, time(14, 0), time(15, 30), "Probability Distributions & CLT", "kavita", [("ananya_ds", "ds_py"), ("kabir_ds", "ds_py")]),
            ("b_ds_py", 9, time(14, 0), time(15, 30), "Hypothesis Testing & A/B Labs", "kavita", [("ananya_ds", "ds_py"), ("kabir_ds", "ds_py")]),
            ("b_ds_py", 5, time(14, 0), time(15, 30), "Exploratory Data Storytelling", "kavita", [("ananya_ds", "ds_py"), ("kabir_ds", "ds_py")]),
            ("b_ds_py", 1, time(14, 0), time(15, 30), "Feature Engineering Pipelines", "kavita", [("ananya_ds", "ds_py"), ("kabir_ds", "ds_py")]),
            ("b_ds_py", 0, time(14, 0), time(15, 30), "Model Drift & Evaluation Metrics", "kavita", [("ananya_ds", "ds_py"), ("kabir_ds", "ds_py")]),
            ("b_ds_py", -4, time(14, 0), time(15, 30), "Upcoming: Time Series Forecasting", "kavita", []),

            # DS-ML-Evening
            ("b_ds_ml", 12, time(16, 0), time(17, 30), "Regularized Linear Models", "kavita", [("ananya_ds", "ds_ml"), ("kabir_ds", "ds_ml")]),
            ("b_ds_ml", 8, time(16, 0), time(17, 30), "Tree Ensembles & XGBoost", "kavita", [("ananya_ds", "ds_ml"), ("kabir_ds", "ds_ml")]),
            ("b_ds_ml", 4, time(16, 0), time(17, 30), "Cross-Validation & Tuning", "kavita", [("ananya_ds", "ds_ml"), ("kabir_ds", "ds_ml")]),
            ("b_ds_ml", 2, time(16, 0), time(17, 30), "Explainability with SHAP", "kavita", [("ananya_ds", "ds_ml"), ("kabir_ds", "ds_ml")]),
            ("b_ds_ml", -2, time(16, 0), time(17, 30), "Upcoming: Clustering & PCA", "kavita", []),

            # CY-NetSec-Cohort
            ("b_cy_net", 14, time(15, 0), time(16, 30), "TCP/IP Packet Analysis", "sneha", [("riya_cy", "cy_net"), ("siddharth_cy", "cy_net")]),
            ("b_cy_net", 10, time(15, 0), time(16, 30), "Firewall Rules & IDS Tuning", "sneha", [("riya_cy", "cy_net"), ("siddharth_cy", "cy_net")]),
            ("b_cy_net", 6, time(15, 0), time(16, 30), "TLS Hardening & PKI", "sneha", [("riya_cy", "cy_net"), ("siddharth_cy", "cy_net")]),
            ("b_cy_net", 1, time(15, 0), time(16, 30), "Zero Trust Network Lab", "sneha", [("riya_cy", "cy_net"), ("siddharth_cy", "cy_net")]),
            ("b_cy_net", 0, time(15, 0), time(16, 30), "Incident Triage Walkthrough", "sneha", [("riya_cy", "cy_net"), ("siddharth_cy", "cy_net")]),

            # UX-Figma-Studio
            ("b_ux_figma", 10, time(11, 0), time(12, 30), "Design Tokens & Grid Rhythm", "rohan", [("neha_ux", "ux_figma"), ("devansh_ux", "ux_figma")]),
            ("b_ux_figma", 6, time(11, 0), time(12, 30), "Auto-Layout Component Variants", "rohan", [("neha_ux", "ux_figma"), ("devansh_ux", "ux_figma")]),
            ("b_ux_figma", 2, time(11, 0), time(12, 30), "Interactive Micro-Prototypes", "rohan", [("neha_ux", "ux_figma"), ("devansh_ux", "ux_figma")]),
            ("b_ux_figma", -3, time(11, 0), time(12, 30), "Upcoming: Usability Critique", "rohan", []),
        ]

        # Deterministic student attendance profiles so charts & <75% risk alerts are varied and realistic
        patterns = {
            "aarav_fs": ["PRESENT", "PRESENT", "PRESENT", "LATE", "PRESENT"],
            "priya_fs": ["PRESENT", "PRESENT", "LATE", "PRESENT", "LEAVE", "PRESENT"],
            "vikram_fs": ["ABSENT", "PRESENT", "ABSENT", "LEAVE", "ABSENT", "LATE", "ABSENT"],
            "ananya_ds": ["PRESENT", "PRESENT", "PRESENT", "PRESENT", "LATE"],
            "kabir_ds": ["PRESENT", "LATE", "PRESENT", "ABSENT", "PRESENT", "PRESENT"],
            "riya_cy": ["PRESENT", "PRESENT", "PRESENT", "LATE", "PRESENT"],
            "siddharth_cy": ["PRESENT", "ABSENT", "PRESENT", "PRESENT", "LEAVE"],
            "neha_ux": ["PRESENT", "PRESENT", "LATE", "PRESENT"],
            "devansh_ux": ["ABSENT", "LEAVE", "PRESENT", "ABSENT"],
        }
        seq_counter = {k: 0 for k in patterns}

        sessions_created = 0
        attendance_created = 0
        for batch_key, days_ago, start_t, end_t, topic, fac_key, targets in session_defs:
            ses_date = today - timedelta(days=days_ago)
            # Ensure scheduled times on today before current local time are marked only if already started
            creator_user = faculty[fac_key].user
            session = ClassSession.objects.create(
                batch=batches[batch_key],
                date=ses_date,
                starts_at=start_t,
                ends_at=end_t,
                topic=topic,
                notes=f"Guided lab session for {batches[batch_key].name}.",
                remarks="Completed on schedule." if days_ago > 0 else ("Live session day." if days_ago == 0 else ""),
                created_by=creator_user,
            )
            sessions_created += 1

            ses_start_dt = timezone.make_aware(datetime.combine(ses_date, start_t), now_local.tzinfo)
            if days_ago < 0 or (days_ago == 0 and now_local < ses_start_dt):
                continue

            for enr_key, mod_key in targets:
                em = enroll_mod_map[(enr_key, mod_key)]
                pat = patterns[enr_key]
                idx = seq_counter[enr_key]
                seq_counter[enr_key] += 1
                att_status = pat[idx % len(pat)]
                remark = {
                    "LATE": "Joined 10 mins after start",
                    "LEAVE": "Approved prior leave note",
                    "ABSENT": "Unexcused absence recorded",
                }.get(att_status, "")
                Attendance.objects.create(
                    session=session,
                    enrollment_module=em,
                    status=att_status,
                    marked_by=creator_user,
                    remarks=remark,
                )
                attendance_created += 1

        AuditLog.objects.create(
            actor=admin_user,
            action="RESET_AND_SEED_DEMO_DATA",
            object_type="System",
            object_id="seed_demo_data",
            description={"seeded_at": now_local.isoformat(), "students": len(students), "courses": 5},
        )

        return {
            "departments": len(departments),
            "faculty": len(faculty),
            "courses": 5,
            "batches": len(batches),
            "students": len(students),
            "sessions": sessions_created,
            "attendance": attendance_created,
            "payments": Payment.objects.count(),
        }
