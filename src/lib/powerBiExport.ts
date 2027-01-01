export interface LiveOrderDoc {
  id: string;
  ownerId: string;
  orderCode: string;
  customerName: string;
  customerState: string;
  category: string;
  status: string;
  itemValue: number;
  freightValue: number;
  orderMonth: string;
  source: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LiveReviewDoc {
  id: string;
  ownerId: string;
  orderCode: string;
  reviewScore: number;
  reviewText: string;
  predictedSentiment: string;
  reviewMonth: string;
  source: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function rowsToCsv(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');
}

export function buildPowerQueryMScript(baseUrl: string): string {
  const origin = baseUrl.replace(/\/+$/, '');
  return `// CommerceIQ — Power Query (M) Live REST Connector
// Paste into Power BI Desktop: Home > Get Data > Blank Query > Advanced Editor
let
    BaseUrl = "${origin}",
    MonthlySentimentRaw = Json.Document(Web.Contents(BaseUrl & "/api/powerbi/reviews-monthly")),
    MonthlyTable = Table.FromList(MonthlySentimentRaw, Splitter.SplitByNothing(), null, null, ExtraValues.Error),
    ExpandedMonthly = Table.ExpandRecordColumn(
        MonthlyTable,
        "Column1",
        {"month", "negative", "neutral", "positive", "total_written", "negative_pct", "provenance"}
    ),
    TypedMonthly = Table.TransformColumnTypes(ExpandedMonthly, {
        {"month", type text},
        {"negative", Int64.Type},
        {"neutral", Int64.Type},
        {"positive", Int64.Type},
        {"total_written", Int64.Type},
        {"negative_pct", type number},
        {"provenance", type text}
    })
in
    TypedMonthly`;
}

export function buildPowerQueryCsvOrdersScript(): string {
  return `// CommerceIQ — Power BI Live Orders Table (from exported CSV or SharePoint/OneDrive sync)
let
    Source = Csv.Document(
        File.Contents("C:\\CommerceIQ\\commerceiq_live_orders.csv"),
        [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]
    ),
    PromotedHeaders = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    TypedOrders = Table.TransformColumnTypes(PromotedHeaders, {
        {"orderCode", type text},
        {"customerName", type text},
        {"customerState", type text},
        {"category", type text},
        {"status", type text},
        {"itemValue", type number},
        {"freightValue", type number},
        {"orderMonth", type text},
        {"source", type text}
    })
in
    TypedOrders`;
}

export const DAX_MEASURES_PACK = `-- CommerceIQ DAX Measures Pack (Power BI Desktop > Modeling > New Measure)

Total Written Reviews =
SUM(MonthlySentiment[total_written])

Positive Sentiment % =
DIVIDE(
    SUM(MonthlySentiment[positive]),
    [Total Written Reviews],
    0
)

Negative Sentiment % =
DIVIDE(
    SUM(MonthlySentiment[negative]),
    [Total Written Reviews],
    0
)

Net Sentiment Score =
([Positive Sentiment %] - [Negative Sentiment %]) * 100

Live Gross Revenue (BRL) =
SUM(LiveOrders[itemValue]) + SUM(LiveOrders[freightValue])

Live Delivered Revenue (BRL) =
CALCULATE(
    SUM(LiveOrders[itemValue]),
    LiveOrders[status] = "delivered"
)

Live Canceled Revenue (BRL) =
CALCULATE(
    SUM(LiveOrders[itemValue]),
    LiveOrders[status] = "canceled"
)

Live Order Count =
DISTINCTCOUNT(LiveOrders[orderCode])

Live Average Order Value =
DIVIDE([Live Gross Revenue (BRL)], [Live Order Count], 0)

Live Delivery Rate % =
DIVIDE(
    CALCULATE([Live Order Count], LiveOrders[status] = "delivered"),
    [Live Order Count],
    0
)`;
