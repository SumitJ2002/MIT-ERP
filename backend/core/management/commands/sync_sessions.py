from django.core.management.base import BaseCommand
from core.batch_sync import sync_due_batches


class Command(BaseCommand):
    help = "Auto-create missing scheduled sessions up to the current date/time and mark overdue batches."

    def handle(self, *args, **options):
        result = sync_due_batches(force=True)
        self.stdout.write(
            self.style.SUCCESS(
                f"Sync complete: {result['sessions_created']} session(s) created, "
                f"{result['batches_overdue']} batch(es) marked Crosses validation date."
            )
        )
