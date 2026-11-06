export function zhPublishStatus(status: string) {
  const map: Record<string, string> = { draft: "草稿", published: "已发布", unpublished: "已下架", archived: "已归档", scheduled: "定时发布" };
  return map[status] || status || "未知";
}

export function zhOrderStatus(status: string) {
  const map: Record<string, string> = {
    pending_payment: "待付款",
    paid: "已付款",
    processing: "处理中",
    shipped: "已发货",
    delivered: "已送达",
    completed: "已完成",
    cancelled: "已取消",
    refunded: "已退款",
    partial_refunded: "部分退款",
    failed: "失败",
  };
  return map[status] || status || "未知";
}

export function zhPaymentStatus(status: string) {
  const map: Record<string, string> = { not_submitted: "未提交支付", pending: "支付处理中", processing: "网关处理中", success: "支付成功", failed: "支付失败", refunded: "已退款", partial_refunded: "部分退款" };
  return map[status] || status || "未知";
}

export function zhPaymentMethod(method: string) {
  const map: Record<string, string> = { card: "信用卡", bank_transfer: "银行转账/T/T", manual_quote: "人工报价" };
  return map[method] || method || "未知";
}

export function zhLeadStatus(status: string) {
  const map: Record<string, string> = { "New Lead": "新线索", "Contact Captured": "已留联系方式", "Order Created": "已创建订单", "Payment Pending": "待付款", Paid: "已付款", Abandoned: "弃单/未完成" };
  return map[status] || status || "未知";
}

export function zhEventType(type: string) {
  const map: Record<string, string> = {
    page_view: "页面访问",
    product_view: "产品详情访问",
    commerce_click: "商业按钮点击",
    checkout_start: "进入结账",
    add_to_cart: "加入购物袋",
    order_created: "创建订单",
    contact_inquiry: "询盘提交",
    form_submit: "表单提交",
  };
  return map[type] || type || "未知事件";
}

export function zhDevice(device: string) {
  const map: Record<string, string> = { Desktop: "电脑", Mobile: "手机", Tablet: "平板", Unknown: "未知" };
  return map[device] || device || "未知";
}
