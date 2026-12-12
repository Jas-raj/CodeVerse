from io import BytesIO
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

from django.utils import timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import (
    getSampleStyleSheet,
    ParagraphStyle,
)
from reportlab.lib.enums import TA_RIGHT, TA_CENTER
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    KeepTogether,
)


NAVY = colors.HexColor("#152A46")
GOLD = colors.HexColor("#B89553")
GRAY = colors.HexColor("#64748B")
LIGHT = colors.HexColor("#F4F6FA")
GREEN = colors.HexColor("#15803D")
ORANGE = colors.HexColor("#C2410C")
BORDER = colors.HexColor("#E2E8F0")


def format_currency(value):
    return f"INR {value:,.2f}"


def format_date(value):
    if not value:
        return "Not recorded"

    return timezone.localtime(
        value,
        ZoneInfo("Asia/Kolkata")
    ).strftime("%d %b %Y, %I:%M %p")


def generate_invoice(booking):

    buffer = BytesIO()

    invoice_number = f"INV-{booking.id:06d}"

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=40,
        leftMargin=40,
        topMargin=35,
        bottomMargin=35,
        title=f"GrandStay {invoice_number}",
        author="GrandStay Hotel Management",
    )

    styles = getSampleStyleSheet()

    styles.add(ParagraphStyle(
        name="HotelName",
        fontName="Helvetica-Bold",
        fontSize=28,
        leading=32,
        textColor=NAVY,
    ))

    styles.add(ParagraphStyle(
        name="InvoiceTitle",
        fontName="Helvetica-Bold",
        fontSize=24,
        leading=28,
        alignment=TA_RIGHT,
        textColor=NAVY,
    ))

    styles.add(ParagraphStyle(
        name="SmallText",
        fontSize=9,
        leading=13,
        textColor=GRAY,
    ))

    styles.add(ParagraphStyle(
        name="RightText",
        fontSize=10,
        leading=14,
        alignment=TA_RIGHT,
        textColor=GRAY,
    ))

    styles.add(ParagraphStyle(
        name="SectionTitle",
        fontName="Helvetica-Bold",
        fontSize=13,
        leading=18,
        textColor=NAVY,
        spaceAfter=8,
    ))

    styles.add(ParagraphStyle(
        name="FooterText",
        fontSize=10,
        leading=15,
        alignment=TA_CENTER,
        textColor=GRAY,
    ))

    styles["Normal"].fontSize = 10
    styles["Normal"].leading = 14
    styles["Normal"].textColor = NAVY

    elements = []

    def paragraph(value, style="Normal"):
        return Paragraph(
            escape(str(value)),
            styles[style]
        )

    # ==================================
    # HOTEL HEADER
    # ==================================

    header = Table(
        [
            [
                Paragraph(
                    "GrandStay",
                    styles["HotelName"]
                ),
                Paragraph(
                    "INVOICE",
                    styles["InvoiceTitle"]
                ),
            ],
            [
                paragraph(
                    "HOTEL MANAGEMENT",
                    "SmallText"
                ),
                paragraph(
                    invoice_number,
                    "RightText"
                ),
            ],
        ],
        colWidths=[300, 200],
    )

    header.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("LINEBELOW", (0, -1), (-1, -1), 2, GOLD),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 12),
    ]))

    elements.append(header)
    elements.append(Spacer(1, 12))

    elements.append(
        paragraph(
            f"Generated: {format_date(timezone.now())}",
            "RightText"
        )
    )

    elements.append(Spacer(1, 18))

    # ==================================
    # CUSTOMER INFORMATION
    # ==================================

    elements.append(
        Paragraph(
            "Customer Information",
            styles["SectionTitle"]
        )
    )

    customer = booking.customer

    customer_data = [
        ["Customer Name", paragraph(customer.name)],
        ["Email", paragraph(customer.email or "N/A")],
        ["Phone", paragraph(customer.phone)],
        ["Country", paragraph(customer.country)],
    ]

    customer_table = Table(
        customer_data,
        colWidths=[150, 350],
    )

    customer_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), LIGHT),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("TEXTCOLOR", (0, 0), (-1, -1), NAVY),
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, BORDER),
    ]))

    elements.append(customer_table)
    elements.append(Spacer(1, 18))

    # ==================================
    # BOOKING INFORMATION
    # ==================================

    elements.append(
        Paragraph(
            "Booking Information",
            styles["SectionTitle"]
        )
    )

    booking_data = [
        ["Booking ID", f"#{booking.id}"],
        ["Room Number", booking.room.room_number],
        ["Room Type", booking.room.room_type],
        ["Scheduled Check-in", format_date(booking.check_in)],
        ["Scheduled Check-out", format_date(booking.check_out)],
        ["Actual Check-in", format_date(booking.actual_check_in)],
        ["Actual Check-out", format_date(booking.actual_check_out)],
        ["Booking Status", booking.status],
    ]

    booking_data = [
        [label, paragraph(value)]
        for label, value in booking_data
    ]

    booking_table = Table(
        booking_data,
        colWidths=[150, 350],
    )

    booking_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), LIGHT),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("TEXTCOLOR", (0, 0), (-1, -1), NAVY),
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, BORDER),
    ]))

    elements.append(booking_table)
    elements.append(Spacer(1, 18))

    # ==================================
    # BILLING INFORMATION
    # ==================================

    billing_data = [
        ["Description", "Amount"],
        [
            "Room Accommodation",
            format_currency(booking.total_amount)
        ],
        [
            "Amount Paid",
            format_currency(booking.deposit)
        ],
        [
            "Outstanding Balance",
            format_currency(booking.balance)
        ],
    ]

    billing_table = Table(
        billing_data,
        colWidths=[320, 180],
    )

    billing_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("TEXTCOLOR", (0, 1), (-1, -1), NAVY),
        ("TEXTCOLOR", (1, 2), (1, 2), GREEN),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("BACKGROUND", (0, -1), (-1, -1), LIGHT),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, BORDER),
    ]))

    if booking.status == "Cancelled":
        payment_status = "CANCELLED"
        status_color = GRAY
    elif booking.balance == 0:
        payment_status = "PAID"
        status_color = GREEN
    else:
        payment_status = "PAYMENT PENDING"
        status_color = ORANGE

    payment_style = ParagraphStyle(
        name="PaymentStatus",
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=16,
        textColor=status_color,
    )

    elements.append(KeepTogether([
        Paragraph(
            "Billing Summary",
            styles["SectionTitle"]
        ),
        billing_table,
        Spacer(1, 12),
        Paragraph(
            f"Payment Status: {payment_status}",
            payment_style
        ),
    ]))

    elements.append(Spacer(1, 22))

    # ==================================
    # FOOTER
    # ==================================

    elements.append(
        Paragraph(
            "<b>Thank you for choosing GrandStay!</b>",
            styles["FooterText"]
        )
    )

    elements.append(
        Paragraph(
            "We look forward to welcoming you again.",
            styles["FooterText"]
        )
    )

    elements.append(Spacer(1, 8))

    elements.append(
        Paragraph(
            "This is a computer-generated billing statement.",
            styles["FooterText"]
        )
    )

    def page_footer(canvas, doc):
        canvas.saveState()
        canvas.setStrokeColor(GOLD)
        canvas.line(40, 28, A4[0] - 40, 28)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(GRAY)
        canvas.drawString(40, 16, invoice_number)
        canvas.drawRightString(
            A4[0] - 40,
            16,
            f"Page {doc.page}"
        )
        canvas.restoreState()

    document.build(
        elements,
        onFirstPage=page_footer,
        onLaterPages=page_footer,
    )

    buffer.seek(0)

    return buffer