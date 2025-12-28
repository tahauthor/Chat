import React from "react";
import { Box, Button, Card, CardContent, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { apiFetch } from "../api/client";

function CheckoutForm(props: { returnUrl: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function pay() {
    setLoading(true);
    setError(null);
    try {
      if (!stripe || !elements) return;
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: props.returnUrl },
      });
      if (result.error) setError(result.error.message ?? "payment_failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Stack spacing={2}>
      <PaymentElement />
      {error && (
        <Typography color="error" variant="body2">
          {error}
        </Typography>
      )}
      <Button onClick={pay} disabled={!stripe || loading}>
        {loading ? "Processing..." : "Pay"}
      </Button>
    </Stack>
  );
}

export function PaymentsPage() {
  const [publishableKey, setPublishableKey] = React.useState<string | null>(null);
  const [clientSecret, setClientSecret] = React.useState<string | null>(null);
  const [sku, setSku] = React.useState("sku_basic");
  const [qty, setQty] = React.useState(1);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiFetch<{ publishableKey: string | null }>("/api/payments/config")
      .then((r) => setPublishableKey(r.publishableKey))
      .catch((e) => setError(e.message));
  }, []);

  async function startCheckout() {
    setError(null);
    try {
      const r = await apiFetch<{ clientSecret: string; amount: number; currency: string }>("/api/payments/checkout", {
        method: "POST",
        body: JSON.stringify({ items: [{ sku, qty }], mode: "one_time" }),
      });
      if (!r.clientSecret) throw new Error("missing_client_secret");
      setClientSecret(r.clientSecret);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "checkout_failed");
    }
  }

  const stripePromise = React.useMemo(() => (publishableKey ? loadStripe(publishableKey) : null), [publishableKey]);

  return (
    <Stack spacing={2}>
      <Typography variant="h5" fontWeight={800}>
        Payments (Stripe)
      </Typography>
      {error && (
        <Typography color="error" variant="body2">
          {error}
        </Typography>
      )}

      {!clientSecret ? (
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="body2" color="text.secondary">
                Demo SKUs are server-validated to prevent tampering.
              </Typography>
              <Box sx={{ display: "grid", gap: 12, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
                <TextField select label="SKU" value={sku} onChange={(e) => setSku(e.target.value)}>
                  <MenuItem value="sku_basic">Basic ($5.00)</MenuItem>
                  <MenuItem value="sku_pro">Pro ($15.00)</MenuItem>
                </TextField>
                <TextField
                  label="Quantity"
                  type="number"
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Math.min(10, Number(e.target.value))))}
                  inputProps={{ min: 1, max: 10 }}
                />
              </Box>
              <Button onClick={startCheckout} disabled={!publishableKey}>
                Start checkout
              </Button>
              {!publishableKey && (
                <Typography variant="body2" color="text.secondary">
                  Configure `STRIPE_PUBLISHABLE_KEY` and `STRIPE_SECRET_KEY` in `.env`.
                </Typography>
              )}
            </Stack>
          </CardContent>
        </Card>
      ) : (
        stripePromise && (
          <Elements stripe={stripePromise} options={{ clientSecret }}>
            <Card>
              <CardContent>
                <CheckoutForm returnUrl={window.location.href} />
              </CardContent>
            </Card>
          </Elements>
        )
      )}
    </Stack>
  );
}

