from django.db import migrations


def add_starter_categories(apps, schema_editor):
    category = apps.get_model("blog", "Category")
    for name in ("HTML/CSS/", "Java/Python/C/C++", "Data Structures"):
        category.objects.using(schema_editor.connection.alias).get_or_create(name=name)


class Migration(migrations.Migration):

    dependencies = [
        ("blog", "0002_comment"),
    ]

    operations = [
        migrations.RunPython(add_starter_categories, migrations.RunPython.noop),
    ]
