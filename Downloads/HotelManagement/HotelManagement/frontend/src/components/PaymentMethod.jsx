import {
    Banknote,
    Smartphone,
    CreditCard,
    Landmark,
    Wallet,
    CircleHelp,
} from "lucide-react";

import "../styles/payments.css";

const METHODS = {
    Cash: {
        icon: Banknote,
        color: "cash",
    },
    UPI: {
        icon: Smartphone,
        color: "upi",
    },
    Card: {
        icon: CreditCard,
        color: "card",
    },
    "Bank Transfer": {
        icon: Landmark,
        color: "bank",
    },
    Other: {
        icon: Wallet,
        color: "other",
    },
    Unknown: {
        icon: CircleHelp,
        color: "unknown",
    },
};

export default function PaymentMethod({ method }) {
    const config = METHODS[method] || METHODS.Unknown;
    const Icon = config.icon;

    return (
        <span className={`gs-payment-method ${config.color}`}>
            <span className="gs-payment-method-icon">
                <Icon size={17} />
            </span>

            <span>{method || "Unknown"}</span>
        </span>
    );
}