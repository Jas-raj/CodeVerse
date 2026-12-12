from decimal import Decimal

from rest_framework import serializers

from .models import Room

from .services import (
    validate_room_creation,
    validate_room_update,
)


# ==========================================
# ROOM SERIALIZER
# ==========================================

class RoomSerializer(serializers.ModelSerializer):

    class Meta:

        model = Room

        fields = "__all__"


    def validate_room_number(self, value):

        value = value.strip()

        if not value:

            raise serializers.ValidationError(
                "Room number is required."
            )

        return value


    def validate_price(self, value):

        if value < Decimal("0.00"):

            raise serializers.ValidationError(
                "Room price cannot be negative."
            )

        return value


    def validate(self, attrs):

        if self.instance is None:

            validate_room_creation(attrs)

        else:

            validate_room_update(
                self.instance,
                attrs
            )

        return attrs


# ==========================================
# CLEANING STATUS SERIALIZER
# ==========================================

class RoomCleaningSerializer(
    serializers.Serializer
):

    cleaning_status = serializers.ChoiceField(
        choices=[
            "Clean",
            "Dirty",
        ]
    )