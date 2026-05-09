class SemanticScholarAdapter {
    id = 'org.semanticscholar';
    name = 'Semantic Scholar';
    availableFormats = [
        { format: 'application/pdf', priority: 1, fetchRequired: false, extension: 'pdf' },
        { format: 'text/html', priority: 2, fetchRequired: true, extension: 'html' },
    ];
    configSchema = {
        id: 'adapter.semanticscholar',
        sections: [
            {
                id: 'general',
                fields: [
                    {
                        key: 'query',
                        type: 'text',
                        defaultValue: '',
                        validation: { required: true },
                    },
                    {
                        key: 'fieldsOfStudy',
                        type: 'multiselect',
                        defaultValue: [],
                        options: [
                            { value: 'Computer Science', i18nKey: 'adapter.semanticscholar.fields.cs' },
                            { value: 'Mathematics', i18nKey: 'adapter.semanticscholar.fields.math' },
                            { value: 'Physics', i18nKey: 'adapter.semanticscholar.fields.physics' },
                            { value: 'Biology', i18nKey: 'adapter.semanticscholar.fields.biology' },
                            { value: 'Medicine', i18nKey: 'adapter.semanticscholar.fields.medicine' },
                            { value: 'Engineering', i18nKey: 'adapter.semanticscholar.fields.engineering' },
                        ],
                    },
                    {
                        key: 'since',
                        type: 'date',
                        defaultValue: '',
                    },
                ],
            },
        ],
    };
    async fetch(options) {
        const { query, fieldsOfStudy } = options.config;
        const limit = options.limit ?? 50;
        const offset = parseInt(options.cursor ?? '0', 10);
        const params = new URLSearchParams({
            query,
            limit: String(limit),
            offset: String(offset),
            fields: 'paperId,title,abstract,authors,year,externalIds,openAccessPdf,citationCount,publicationDate',
        });
        if (fieldsOfStudy?.length) {
            params.set('fieldsOfStudy', fieldsOfStudy.join(','));
        }
        const response = await fetch(`https://api.semanticscholar.org/graph/v1/paper/search?${params}`, {
            headers: { 'User-Agent': 'Yandu/1.0' },
        });
        if (!response.ok) {
            throw new Error(`Semantic Scholar API error: ${response.status}`);
        }
        const data = await response.json();
        const items = data.data ?? [];
        const entries = items
            .map((item) => {
            const publishedAt = item.publicationDate
                ? new Date(item.publicationDate)
                : item.year
                    ? new Date(`${item.year}-01-01`)
                    : new Date();
            return {
                id: item.paperId,
                externalIds: {
                    ...(item.externalIds?.DOI ? { doi: item.externalIds.DOI } : {}),
                    ...(item.externalIds?.ArXiv ? { arxiv: item.externalIds.ArXiv } : {}),
                    ...(item.externalIds?.PubMed ? { pmid: item.externalIds.PubMed } : {}),
                },
                title: item.title || 'Untitled',
                abstract: item.abstract || '',
                authors: item.authors.map((a) => a.name),
                publishedAt,
                availableFormats: item.openAccessPdf?.url ? ['application/pdf'] : ['text/html'],
                sourceUrl: item.openAccessPdf?.url || `https://www.semanticscholar.org/paper/${item.paperId}`,
                metadata: {
                    citationCount: item.citationCount ?? 0,
                    year: item.year,
                },
            };
        })
            .filter((entry) => {
            if (!options.since)
                return true;
            return entry.publishedAt >= options.since;
        });
        return {
            entries,
            nextCursor: String(offset + items.length),
            hasMore: items.length >= limit,
        };
    }
    resolveDownload(_externalIds) {
        return null;
    }
    async fetchFormat(entryId, format) {
        if (format !== 'text/html') {
            throw new Error(`Unsupported format: ${format}`);
        }
        const response = await fetch(`https://www.semanticscholar.org/paper/${entryId}`, {
            headers: { 'User-Agent': 'Yandu/1.0' },
        });
        if (!response.ok) {
            throw new Error(`Failed to fetch HTML: ${response.status}`);
        }
        return response.blob();
    }
}
export default {
    name: '@yandu/plugin-feed-semantic-scholar',
    version: '1.0.0',
    register(system) {
        const adapter = new SemanticScholarAdapter();
        system.capabilities.register({ type: 'feed', id: adapter.id, name: adapter.name }, adapter);
    },
};
