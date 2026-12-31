declare module 'react-native-razorpay' {
  type Options = {
    key: string;
    order_id: string;
    /** In paise. */
    amount: number;
    currency: string;
    name: string;
    description?: string;
    prefill?: { name?: string; contact?: string; email?: string; method?: string };
    theme?: { color?: string };
  };
  const RazorpayCheckout: {
    /** Rejects when the person closes the page or the payment fails. */
    open(options: Options): Promise<{ razorpay_payment_id: string }>;
  };
  export default RazorpayCheckout;
}
