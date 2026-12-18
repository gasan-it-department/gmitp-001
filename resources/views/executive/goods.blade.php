<!doctype html><html><head><meta charset="utf-8"><style>
body{font:10px "DejaVu Sans";color:#203c35}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{text-align:left;padding:5px;border-bottom:1px solid #dde5df;word-wrap:break-word}th{background:#e5f1eb}h2{page-break-after:avoid}
</style></head><body><h1>{{ $municipality }} | Goods Distribution</h1>
@foreach($tables as $title=>$rows)
<h2>{{ $title }}</h2><table><thead><tr>@foreach($rows[0] as $heading)<th>{{ $heading }}</th>@endforeach</tr></thead>
<tbody>@forelse(array_slice($rows,1) as $row)<tr>@foreach($row as $cell)<td>{{ $cell }}</td>@endforeach</tr>@empty<tr><td colspan="{{ count($rows[0]) }}">No records</td></tr>@endforelse</tbody></table>
@endforeach</body></html>
