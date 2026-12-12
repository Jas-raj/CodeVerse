from io import BytesIO
from xml.sax.saxutils import escape

from django.utils import timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import (
    getSampleStyleSheet,
    ParagraphStyle,
)
from reportlab.lib.enums import (
    TA_LEFT,
    TA_CENTER,
    TA_RIGHT,
)

from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    LongTable,
    KeepTogether,
)


# ==========================================
# GRANDSTAY BRAND COLORS
# ==========================================

NAVY = colors.HexColor("#172B46")

GOLD = colors.HexColor("#C5A059")

LIGHT_GRAY = colors.HexColor("#F1F5F9")

GRAY = colors.HexColor("#64748B")

DARK = colors.HexColor("#1E293B")

BORDER = colors.HexColor("#E2E8F0")

GREEN = colors.HexColor("#15803D")

RED = colors.HexColor("#B91C1C")

WHITE = colors.white


# ==========================================
# FORMAT CURRENCY
# ==========================================

def format_currency(amount):

    return f"INR {amount:,.2f}"


# ==========================================
# FORMAT DATE AND TIME
# ==========================================

def format_datetime(value):

    if not value:

        return "Not available"

    if timezone.is_aware(value):

        value = timezone.localtime(value)

    return value.strftime(
        "%d %b %Y, %I:%M %p %Z"
    ).strip()


# ==========================================
# SAFE PARAGRAPH TEXT
# ==========================================

def safe_text(value):

    if value is None or value == "":

        return "Not available"

    return escape(
        str(value)
    ).replace("\n", "<br/>")


# ==========================================
# RECEIPT STYLES
# ==========================================

def get_receipt_styles():

    styles = getSampleStyleSheet()

    styles.add(
        ParagraphStyle(
            name="HotelName",
            fontName="Helvetica-Bold",
            fontSize=25,
            leading=29,
            textColor=NAVY,
            alignment=TA_LEFT,
        )
    )

    styles.add(
        ParagraphStyle(
            name="HotelSubtitle",
            fontName="Helvetica",
            fontSize=9,
            leading=12,
            textColor=GRAY,
        )
    )

    styles.add(
        ParagraphStyle(
            name="ReceiptTitle",
            fontName="Helvetica-Bold",
            fontSize=16,
            leading=20,
            textColor=NAVY,
            alignment=TA_RIGHT,
        )
    )

    styles.add(
        ParagraphStyle(
            name="ReceiptReference",
            fontName="Helvetica",
            fontSize=9,
            leading=12,
            textColor=GRAY,
            alignment=TA_RIGHT,
        )
    )

    styles.add(
        ParagraphStyle(
            name="SectionTitle",
            fontName="Helvetica-Bold",
            fontSize=12,
            leading=15,
            textColor=NAVY,
            spaceBefore=10,
            spaceAfter=7,
        )
    )

    styles.add(
        ParagraphStyle(
            name="FieldLabel",
            fontName="Helvetica-Bold",
            fontSize=9,
            leading=12,
            textColor=DARK,
        )
    )

    styles.add(
        ParagraphStyle(
            name="FieldValue",
            fontName="Helvetica",
            fontSize=9,
            leading=12,
            textColor=DARK,
            splitLongWords=True,
        )
    )

    styles.add(
        ParagraphStyle(
            name="AmountLabel",
            fontName="Helvetica",
            fontSize=10,
            leading=13,
            textColor=WHITE,
            alignment=TA_CENTER,
        )
    )

    styles.add(
        ParagraphStyle(
            name="AmountValue",
            fontName="Helvetica-Bold",
            fontSize=27,
            leading=33,
            textColor=WHITE,
            alignment=TA_CENTER,
        )
    )

    styles.add(
        ParagraphStyle(
            name="ReceiptNote",
            fontName="Helvetica",
            fontSize=9,
            leading=13,
            textColor=GRAY,
            splitLongWords=True,
        )
    )

    styles.add(
        ParagraphStyle(
            name="ThankYou",
            fontName="Helvetica-Bold",
            fontSize=11,
            leading=15,
            textColor=NAVY,
            alignment=TA_CENTER,
        )
    )

    styles.add(
        ParagraphStyle(
            name="Disclaimer",
            fontName="Helvetica",
            fontSize=8,
            leading=11,
            textColor=GRAY,
            alignment=TA_CENTER,
        )
    )

    return styles


# ==========================================
# INFORMATION TABLE
# ==========================================

def create_information_table(
    rows,
    styles,
    width
):

    data = []

    for label, value in rows:

        data.append([

            Paragraph(
                safe_text(label),
                styles["FieldLabel"]
            ),

            Paragraph(
                safe_text(value),
                styles["FieldValue"]
            ),

        ])

    table = LongTable(
        data,
        colWidths=[
            width * 0.34,
            width * 0.66,
        ],
        hAlign="LEFT",
        splitByRow=1,
        splitInRow=1,
    )

    table.setStyle(
        TableStyle([

            (
                "BACKGROUND",
                (0, 0),
                (0, -1),
                LIGHT_GRAY
            ),

            (
                "VALIGN",
                (0, 0),
                (-1, -1),
                "TOP"
            ),

            (
                "LEFTPADDING",
                (0, 0),
                (-1, -1),
                9
            ),

            (
                "RIGHTPADDING",
                (0, 0),
                (-1, -1),
                9
            ),

            (
                "TOPPADDING",
                (0, 0),
                (-1, -1),
                6
            ),

            (
                "BOTTOMPADDING",
                (0, 0),
                (-1, -1),
                6
            ),

            (
                "LINEBELOW",
                (0, 0),
                (-1, -1),
                0.5,
                BORDER
            ),

            (
                "BOX",
                (0, 0),
                (-1, -1),
                0.5,
                BORDER
            ),

        ])
    )

    return table


# ==========================================
# RECEIPT HEADER
# ==========================================

def create_header(
    payment,
    styles,
    width
):

    is_refund = (
        payment.transaction_type == "Refund"
    )

    receipt_title = (
        "REFUND RECEIPT"
        if is_refund
        else "PAYMENT RECEIPT"
    )

    left_content = [

        Paragraph(
            "GrandStay",
            styles["HotelName"]
        ),

        Paragraph(
            "HOTEL MANAGEMENT",
            styles["HotelSubtitle"]
        ),

    ]

    right_content = [

        Paragraph(
            receipt_title,
            styles["ReceiptTitle"]
        ),

        Paragraph(
            f"Booking #{payment.booking_id:06d}",
            styles["ReceiptReference"]
        ),

    ]

    table = Table(

        [[left_content, right_content]],

        colWidths=[
            width * 0.48,
            width * 0.52,
        ],

    )

    table.setStyle(
        TableStyle([

            (
                "VALIGN",
                (0, 0),
                (-1, -1),
                "TOP"
            ),

            (
                "LEFTPADDING",
                (0, 0),
                (-1, -1),
                0
            ),

            (
                "RIGHTPADDING",
                (0, 0),
                (-1, -1),
                0
            ),

            (
                "BOTTOMPADDING",
                (0, 0),
                (-1, -1),
                10
            ),

            (
                "LINEBELOW",
                (0, 0),
                (-1, -1),
                2,
                GOLD
            ),

        ])
    )

    return table


# ==========================================
# TRANSACTION AMOUNT CARD
# ==========================================

def create_amount_card(
    payment,
    styles,
    width
):

    is_refund = (
        payment.transaction_type == "Refund"
    )

    label = (
        "AMOUNT REFUNDED"
        if is_refund
        else "AMOUNT RECEIVED"
    )

    status = (
        "Refund recorded"
        if is_refund
        else "Payment recorded"
    )

    background = RED if is_refund else NAVY

    data = [

        [
            Paragraph(
                label,
                styles["AmountLabel"]
            )
        ],

        [
            Paragraph(
                format_currency(payment.amount),
                styles["AmountValue"]
            )
        ],

        [
            Paragraph(
                status,
                styles["AmountLabel"]
            )
        ],

    ]

    table = Table(
        data,
        colWidths=[width]
    )

    table.setStyle(
        TableStyle([

            (
                "BACKGROUND",
                (0, 0),
                (-1, -1),
                background
            ),

            (
                "TOPPADDING",
                (0, 0),
                (-1, -1),
                5
            ),

            (
                "BOTTOMPADDING",
                (0, 0),
                (-1, -1),
                5
            ),

            (
                "TOPPADDING",
                (0, 0),
                (0, 0),
                13
            ),

            (
                "BOTTOMPADDING",
                (0, -1),
                (0, -1),
                13
            ),

        ])
    )

    return table


# ==========================================
# PAGE FOOTER
# ==========================================

def draw_footer(canvas, doc):

    canvas.saveState()

    page_width, page_height = A4

    canvas.setStrokeColor(GOLD)

    canvas.setLineWidth(1)

    canvas.line(
        doc.leftMargin,
        38,
        page_width - doc.rightMargin,
        38
    )

    canvas.setFont(
        "Helvetica",
        8
    )

    canvas.setFillColor(GRAY)

    canvas.drawString(
        doc.leftMargin,
        24,
        "GrandStay Hotel Management"
    )

    canvas.drawRightString(
        page_width - doc.rightMargin,
        24,
        f"Page {doc.page}"
    )

    canvas.restoreState()


# ==========================================
# GENERATE PAYMENT OR REFUND RECEIPT
# ==========================================

def generate_payment_receipt(payment):

    buffer = BytesIO()

    booking = payment.booking

    customer = booking.customer

    room = booking.room

    is_refund = (
        payment.transaction_type == "Refund"
    )

    document_title = (
        "GrandStay Refund Receipt"
        if is_refund
        else "GrandStay Payment Receipt"
    )

    doc = SimpleDocTemplate(

        buffer,

        pagesize=A4,

        rightMargin=34,

        leftMargin=34,

        topMargin=32,

        bottomMargin=54,

        title=document_title,

        author="GrandStay Hotel Management",

    )

    styles = get_receipt_styles()

    width = doc.width

    elements = []

    # ======================================
    # HEADER
    # ======================================

    elements.append(
        create_header(
            payment,
            styles,
            width
        )
    )

    elements.append(Spacer(1, 10))

    elements.append(
        Paragraph(
            "<b>Transaction reference:</b> "
            + safe_text(
                payment.transaction_reference
            ),
            styles["ReceiptNote"]
        )
    )

    elements.append(Spacer(1, 12))

    # ======================================
    # TRANSACTION AMOUNT
    # ======================================

    elements.append(
        create_amount_card(
            payment,
            styles,
            width
        )
    )

    elements.append(Spacer(1, 7))

    # ======================================
    # CUSTOMER INFORMATION
    # ======================================

    elements.append(
        Paragraph(
            "Customer and Booking Information",
            styles["SectionTitle"]
        )
    )

    customer_rows = [

        (
            "Customer name",
            customer.name
        ),

        (
            "Booking ID",
            f"#{booking.id:06d}"
        ),

        (
            "Room number",
            room.room_number
        ),

        (
            "Room type",
            room.room_type
        ),

    ]

    elements.append(
        create_information_table(
            customer_rows,
            styles,
            width
        )
    )

    # ======================================
    # TRANSACTION INFORMATION
    # ======================================

    elements.append(
        Paragraph(
            "Transaction Details",
            styles["SectionTitle"]
        )
    )

    recorded_by = (

        payment.recorded_by.username

        if payment.recorded_by

        else "Not available"

    )

    date_label = (

        "Imported on"

        if payment.is_legacy

        else "Recorded on"

    )

    transaction_rows = [

        (
            "Transaction type",
            payment.transaction_type
        ),

        (
            "Payment method",
            payment.payment_method
        ),

        (
            "External reference",
            payment.external_reference
            or "Not provided"
        ),

        (
            date_label,
            format_datetime(
                payment.created_at
            )
        ),

        (
            "Recorded by",
            recorded_by
        ),

    ]

    # Original payment reference for refunds

    if is_refund:

        original_reference = (

            payment.original_payment
            .transaction_reference

            if payment.original_payment

            else "Not available"

        )

        transaction_rows.append((

            "Original payment",

            original_reference,

        ))

    elements.append(
        create_information_table(
            transaction_rows,
            styles,
            width
        )
    )

    # ======================================
    # NOTES OR REFUND REASON
    # ======================================

    if payment.notes:

        section_title = (

            "Refund Reason"

            if is_refund

            else "Payment Notes"

        )

        elements.append(
            Paragraph(
                section_title,
                styles["SectionTitle"]
            )
        )

        elements.append(
            Paragraph(
                safe_text(payment.notes),
                styles["FieldValue"]
            )
        )

    # ======================================
    # LEGACY PAYMENT NOTICE
    # ======================================

    if payment.is_legacy:

        elements.append(Spacer(1, 10))

        elements.append(
            Paragraph(

                "<b>Historical transaction:</b> "
                "This record represents an imported "
                "historical booking deposit. "
                "The original transaction date, "
                "payment method and staff details "
                "may not be available.",

                styles["ReceiptNote"]

            )
        )

    # ======================================
    # THANK YOU AND DISCLAIMER
    # ======================================

    elements.append(
        KeepTogether([

            Spacer(1, 18),

            Paragraph(

                "Thank you for choosing GrandStay.",

                styles["ThankYou"]

            ),

            Spacer(1, 5),

            Paragraph(

                "This computer-generated receipt "
                "documents a recorded financial "
                "transaction. It is not independent "
                "confirmation of bank settlement "
                "or a GST tax invoice.",

                styles["Disclaimer"]

            ),

        ])
    )

    # ======================================
    # BUILD PDF
    # ======================================

    doc.build(

        elements,

        onFirstPage=draw_footer,

        onLaterPages=draw_footer,

    )

    buffer.seek(0)

    return buffer