import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  contactUrl,
  emptyPurchaseForm,
  externalLinkAttrs,
  paymentOptions,
  purchasePlans,
} from "@/lib/kegel";

type PurchaseForm = typeof emptyPurchaseForm;
type PurchaseFormKey = keyof PurchaseForm;
type PaymentOption = (typeof paymentOptions)[number];

function getInitialPurchaseForm(): PurchaseForm {
  if (typeof window === "undefined") return emptyPurchaseForm;

  const plan = new URLSearchParams(window.location.search).get("plan");
  const validPlan = purchasePlans.some((item) => item.id === plan)
    ? (plan as PurchaseForm["plan"])
    : emptyPurchaseForm.plan;

  return {
    ...emptyPurchaseForm,
    plan: validPlan,
  };
}

function purchaseSummary(form: PurchaseForm) {
  const plan = purchasePlans.find((item) => item.id === form.plan) || purchasePlans[1];
  return [
    `授权类型：${plan.name}`,
    `价格：¥${plan.price}`,
    `邮箱：${form.email}`,
    `辅助联系方式：${form.contact || "未填写"}`,
    `机器码：${form.machineCode}`,
    `付款方式：${form.paymentMethod || "未填写"}`,
    `付款备注：${form.paymentNo || "未填写"}`,
    `补充说明：${form.note || "无"}`,
  ].join("\n");
}

function PaymentDialog({
  amount,
  method,
  onClose,
  planName,
}: {
  amount: string;
  method: PaymentOption;
  onClose: () => void;
  planName: string;
}) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] grid place-items-center p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${method.label}收款码`}
    >
      <button
        className="absolute inset-0 bg-body/80 backdrop-blur-xl"
        type="button"
        aria-label="关闭收款码"
        onClick={onClose}
      />
      <div className="relative z-[10000] w-full max-w-md rounded-3xl border border-border/10 bg-card p-8 text-center shadow-2xl">
        <button
          className="absolute right-4 top-4 size-9 rounded-full border border-border/10 bg-gradient-dark text-text"
          type="button"
          aria-label="关闭收款码"
          onClick={onClose}
        >
          ×
        </button>
        <span className="gradient-text-primary font-medium">{method.label}付款</span>
        <h2 className="mt-3 text-h4 font-medium">{planName}</h2>
        <strong className="my-5 block text-[56px] font-light leading-none text-text">
          ¥{amount}
        </strong>
        <img
          className="mx-auto w-64 rounded-3xl"
          src={method.image}
          alt={`${method.label}收款码`}
        />
        <p className="mt-5 text-gray">
          扫码付款后，填写邮箱、机器码并复制给我们核对，您也可以选择稍后付款。
        </p>
      </div>
    </div>,
    document.body,
  );
}

export default function PurchaseForm() {
  const [form, setForm] = useState<PurchaseForm>(getInitialPurchaseForm);
  const [status, setStatus] = useState<"idle" | "done">("idle");
  const [message, setMessage] = useState("");
  const [activePayment, setActivePayment] = useState<PaymentOption | null>(null);
  const selectedPlan = purchasePlans.find((item) => item.id === form.plan) || purchasePlans[1];

  useEffect(() => {
    if (!activePayment) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActivePayment(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [activePayment]);

  const updateForm = (key: PurchaseFormKey, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const choosePayment = (option: PaymentOption) => {
    updateForm("paymentMethod", option.label);
    setActivePayment(option);
  };

  const submit = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const normalized: PurchaseForm = {
      ...form,
      email: form.email.trim(),
      contact: form.contact.trim(),
      machineCode: form.machineCode.trim(),
      paymentMethod: form.paymentMethod.trim(),
      paymentNo: form.paymentNo.trim(),
      note: form.note.trim(),
    };

    if (!normalized.paymentMethod) {
      setMessage("请选择付款方式");
      return;
    }
    if (!normalized.email || !normalized.machineCode) {
      setMessage("请填写邮箱和机器码");
      return;
    }

    setMessage("");
    try {
      await navigator.clipboard.writeText(purchaseSummary(normalized));
      setStatus("done");
      setMessage("购买信息已复制，请在 QQ 频道发送付款记录");
    } catch {
      setMessage("复制失败，请手动复制页面中的购买信息");
      setStatus("idle");
      return;
    }
    setForm(normalized);
  };
  return (
    <section>
      <div className="main-container">
        <div className="container">
          <div className="container-padding-y container-padding-x">
            <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
              <form
                className="rounded-3xl border border-border/6 bg-card/70 p-2.5"
                onSubmit={submit}
              >
                <div className="rounded-3xl border border-border/6 bg-card p-7.5">
                  <div className="mb-8 flex items-start gap-4">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-button font-semibold text-text-dark">
                      01
                    </span>
                    <div>
                      <h2 className="text-h4 font-medium">选择授权</h2>
                      <p className="mt-2 text-gray">选择适合当前电脑的授权</p>
                    </div>
                  </div>

                  <div
                    className="grid gap-3 md:grid-cols-2"
                    role="radiogroup"
                    aria-label="选择授权类型"
                  >
                    {purchasePlans.map((plan) => (
                      <button
                        className={`rounded-3xl border p-5 text-left transition hover:border-primary/50 ${
                          form.plan === plan.id
                            ? "border-primary/60 bg-primary/10"
                            : "border-border/6 bg-gradient-dark"
                        }`}
                        key={plan.id}
                        type="button"
                        role="radio"
                        aria-checked={form.plan === plan.id}
                        onClick={() => updateForm("plan", plan.id)}
                      >
                        <span className="block font-medium text-text">{plan.name}</span>
                        <strong className="mt-3 block text-h3 font-light text-text">
                          ¥{plan.price}
                          {plan.originalPrice ? (
                            <span className="ml-3 align-middle text-base text-gray line-through decoration-text-light/60 decoration-2">
                              ¥{plan.originalPrice}
                            </span>
                          ) : null}
                        </strong>
                        <small className="mt-2 block text-gray">{plan.desc}</small>
                      </button>
                    ))}
                  </div>

                  <div className="mb-8 mt-12 flex items-start gap-4">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-button font-semibold text-text-dark">
                      03
                    </span>
                    <div>
                      <h2 className="text-h4 font-medium">填写授权信息</h2>
                      <p className="mt-2 text-gray">用于核对付款并发送授权码</p>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="block">
                      <span className="mb-2 block font-medium text-text">邮箱</span>
                      <input
                        required
                        className="w-full rounded-2xl border border-border/6 bg-body px-4 py-3 text-text outline-none transition focus:border-primary/60"
                        type="email"
                        value={form.email}
                        placeholder="customer@example.com"
                        onChange={(event) => updateForm("email", event.target.value)}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-2 block font-medium text-text">辅助联系方式</span>
                      <input
                        className="w-full rounded-2xl border border-border/6 bg-body px-4 py-3 text-text outline-none transition focus:border-primary/60"
                        value={form.contact}
                        placeholder="QQ / 微信，可选"
                        onChange={(event) => updateForm("contact", event.target.value)}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-2 block font-medium text-text">付款备注</span>
                      <input
                        className="w-full rounded-2xl border border-border/6 bg-body px-4 py-3 text-text outline-none transition focus:border-primary/60"
                        value={form.paymentNo}
                        placeholder="转账备注或付款昵称"
                        onChange={(event) => updateForm("paymentNo", event.target.value)}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-2 block font-medium text-text">机器码</span>
                      <input
                        required
                        className="w-full rounded-2xl border border-border/6 bg-body px-4 py-3 text-text outline-none transition focus:border-primary/60"
                        value={form.machineCode}
                        placeholder="在桌面应用授权页面复制当前机器码"
                        onChange={(event) => updateForm("machineCode", event.target.value)}
                      />
                    </label>
                  </div>

                  <label className="mt-4 block">
                    <span className="mb-2 block font-medium text-text">补充说明</span>
                    <input
                      className="w-full rounded-2xl border border-border/6 bg-body px-4 py-3 text-text outline-none transition focus:border-primary/60"
                      value={form.note}
                      placeholder="可填写发码偏好或其他备注"
                      onChange={(event) => updateForm("note", event.target.value)}
                    />
                  </label>

                  {message ? (
                    <div className="mt-5 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-text">
                      {message}
                    </div>
                  ) : null}

                  <div className="mt-7 flex flex-wrap gap-3">
                    <button className="btn btn-primary" type="submit">
                      {status === "done" ? "重新复制购买信息" : "复制购买信息"}
                    </button>
                    <a className="btn btn-dark" {...externalLinkAttrs(contactUrl)}>
                      打开 QQ 频道
                    </a>
                  </div>
                </div>
              </form>

              <aside className="rounded-3xl border border-border/6 bg-card/70 p-2.5 lg:sticky lg:top-30">
                <div className="rounded-3xl border border-border/6 bg-card p-7.5">
                  <span className="gradient-text-primary font-medium">订单摘要</span>
                  <h3 className="mt-4 text-h4 font-medium">{selectedPlan.name}</h3>
                  <div className="mt-6 text-[64px] font-light leading-none text-text">
                    ¥{selectedPlan.price}
                    {selectedPlan.originalPrice ? (
                      <span className="ml-4 align-middle text-xl text-gray line-through decoration-text-light/60 decoration-2">
                        ¥{selectedPlan.originalPrice}
                      </span>
                    ) : null}
                  </div>
                  <dl className="mt-8 flex flex-col gap-4">
                    <div className="flex justify-between gap-4 border-b border-border/6 pb-4">
                      <dt className="text-gray">付款方式</dt>
                      <dd className="m-0 text-text">{form.paymentMethod || "未选择"}</dd>
                    </div>
                    <div className="flex justify-between gap-4 border-b border-border/6 pb-4">
                      <dt className="text-gray">授权设备</dt>
                      <dd className="m-0 text-text">当前电脑</dd>
                    </div>
                    <div className="flex justify-between gap-4 border-b border-border/6 pb-4">
                      <dt className="text-gray">发码方式</dt>
                      <dd className="m-0 text-text">QQ 频道</dd>
                    </div>
                  </dl>
                  <p className="mt-6 text-gray">复制购买信息后，在 QQ 频道发送付款记录。</p>

                  <div className="mt-8 border-t border-border/6 pt-8">
                    <div className="mb-5 flex items-start gap-4">
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-button font-semibold text-text-dark">
                        02
                      </span>
                      <div>
                        <h2 className="text-h4 font-medium">选择付款方式</h2>
                        <p className="mt-2 text-gray">在确认订单金额后扫码付款</p>
                      </div>
                    </div>

                    <div className="grid gap-3" aria-label="选择付款方式">
                      {paymentOptions.map((option) => (
                        <button
                          className={`rounded-3xl border p-5 text-left transition hover:border-primary/50 ${
                            form.paymentMethod === option.label
                              ? "border-primary/60 bg-primary/10"
                              : "border-border/6 bg-gradient-dark"
                          }`}
                          key={option.id}
                          type="button"
                          onClick={() => choosePayment(option)}
                        >
                          <strong className="block text-text">{option.label}</strong>
                          <small className="mt-2 block text-gray">{option.hint}</small>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </div>
      </div>
      {activePayment ? (
        <PaymentDialog
          amount={selectedPlan.price}
          method={activePayment}
          planName={selectedPlan.name}
          onClose={() => setActivePayment(null)}
        />
      ) : null}
    </section>
  );
}
