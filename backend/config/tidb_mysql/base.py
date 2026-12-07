from django.db.backends.mysql import base as mysql_base
from django.db.backends.mysql.schema import DatabaseSchemaEditor as MySQLSchemaEditor


class TiDBSchemaEditor(MySQLSchemaEditor):
    """TiDB rejects multiple DDL specs referencing a newly added column in one ALTER TABLE."""

    sql_create_column_inline_fk = None


class DatabaseWrapper(mysql_base.DatabaseWrapper):
    SchemaEditorClass = TiDBSchemaEditor
