export function downloadSitRepCSV(incidents) {
    const headers = [
        'Incident ID',
        'Title',
        'Category',
        'Location',
        'Latitude',
        'Longitude',
        'Severity (1-5)',
        'Ground Confirmations',
        'Status',
        'Est. Affected',
        'Actual Served',
        'On-Time SLA',
        'Requested Needs',
        'Reported At',
    ];

    const rows = incidents.map((inc) => [
        inc._id,
        `"${(inc.title || '').replace(/"/g, '""')}"`,
        inc.category,
        `"${(inc.addressText || 'Guwahati').replace(/"/g, '""')}"`,
        inc.location?.coordinates?.[1] ?? '',
        inc.location?.coordinates?.[0] ?? '',
        inc.aiVerification?.severityLevel ?? '',
        inc.confirmedBy?.length ?? 0,
        inc.status,
        inc.estimatedAffectedCount ?? 0,
        inc.actualPeopleServed ?? 0,
        inc.onTimeFulfillment === true ? 'Yes' : inc.onTimeFulfillment === false ? 'No' : 'Pending',
        `"${(inc.requestedNeeds || []).join('; ')}"`,
        new Date(inc.createdAt).toISOString(),
    ]);

    const csvContent =
        'data:text/csv;charset=utf-8,' +
        [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `NORDEX_SitRep_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}