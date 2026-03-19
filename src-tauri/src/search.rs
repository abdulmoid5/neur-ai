use reqwest::header;
use scraper::{Html, Selector};
use serde::Serialize;
use tauri::command;

#[derive(Debug, Serialize, Clone)]
pub struct SearchResult {
    pub title: String,
    pub url: String,
    pub description: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub page_content: Option<String>,
}

fn build_client() -> reqwest::Client {
    let mut headers = header::HeaderMap::new();
    headers.insert(
        header::ACCEPT,
        header::HeaderValue::from_static("text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"),
    );
    headers.insert(
        header::ACCEPT_LANGUAGE,
        header::HeaderValue::from_static("en-US,en;q=0.9"),
    );

    reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
        .default_headers(headers)
        .build()
        .unwrap_or_default()
}

/// Extract readable text content from a web page HTML
fn extract_page_text(html: &str) -> String {
    let document = Html::parse_document(html);

    // Tags whose text should be excluded even inside the selected container
    let skip_tags: std::collections::HashSet<&str> =
        ["script", "style", "nav", "footer", "header", "noscript", "iframe", "svg"]
            .iter()
            .copied()
            .collect();

    // Try specific content selectors first, fall back to body
    let specific_sel = Selector::parse("article, main, .content, .post-content, .entry-content, .article-body, [role='main']").unwrap();
    let body_sel = Selector::parse("body").unwrap();

    let container = document.select(&specific_sel).next()
        .or_else(|| document.select(&body_sel).next());

    let mut text = String::new();
    if let Some(root) = container {
        for node in root.descendants() {
            if let Some(el) = node.value().as_element() {
                if skip_tags.contains(el.name()) {
                    continue;
                }
            }
            if let Some(txt) = node.value().as_text() {
                let trimmed = txt.trim();
                if !trimmed.is_empty() {
                    if !text.is_empty() {
                        text.push(' ');
                    }
                    text.push_str(trimmed);
                }
            }
        }
    }

    // Truncate to ~800 words to fit in context
    let words: Vec<&str> = text.split_whitespace().collect();
    if words.len() > 800 {
        words[..800].join(" ") + "..."
    } else {
        words.join(" ")
    }
}

/// Fetch page content for a single URL
async fn fetch_page(client: &reqwest::Client, url: &str) -> Option<String> {
    let res = client
        .get(url)
        .timeout(std::time::Duration::from_secs(5))
        .send()
        .await
        .ok()?;

    if !res.status().is_success() {
        return None;
    }

    let html = res.text().await.ok()?;
    let content = extract_page_text(&html);
    if content.len() > 50 {
        Some(content)
    } else {
        None
    }
}

#[command]
pub async fn web_search(query: String, provider: String, api_key: Option<String>, endpoint: Option<String>) -> Result<Vec<SearchResult>, String> {
    let client = build_client();

    let mut results = match provider.as_str() {
        "duckduckgo" => search_duckduckgo(&client, &query).await?,
        "brave" => {
            let key = api_key.unwrap_or_default();
            if key.is_empty() {
                return Err("Brave Search API key is not configured. Add it in Settings → Web Search.".into());
            }
            search_brave(&query, &key).await?
        }
        "searxng" => {
            let ep = endpoint.unwrap_or_else(|| "http://localhost:8888".into());
            search_searxng(&query, &ep).await?
        }
        _ => return Err(format!("Unknown search provider: {}", provider)),
    };

    // Fetch actual page content for top 3 results to provide richer context
    if !results.is_empty() {
        let fetch_count = results.len().min(3);
        let mut futures = Vec::new();
        for i in 0..fetch_count {
            futures.push(fetch_page(&client, &results[i].url));
        }
        let contents = futures::future::join_all(futures).await;
        for (i, content) in contents.into_iter().enumerate() {
            results[i].page_content = content;
        }
    }

    Ok(results)
}

// Sync HTML parsing — keeps non-Send types off async boundaries
fn parse_lite_html(html: &str) -> Vec<SearchResult> {
    let document = Html::parse_document(html);
    let link_sel = Selector::parse("a[rel='nofollow']").unwrap();
    let snippet_sel = Selector::parse("td.result-snippet").unwrap();

    let links: Vec<(String, String)> = document
        .select(&link_sel)
        .filter_map(|el| {
            let url = el.value().attr("href")?.to_string();
            if url.starts_with("http") && !url.contains("duckduckgo.com") {
                let title = el.text().collect::<Vec<_>>().join("").trim().to_string();
                if !title.is_empty() { Some((url, title)) } else { None }
            } else {
                None
            }
        })
        .collect();

    let snippets: Vec<String> = document
        .select(&snippet_sel)
        .map(|el| el.text().collect::<Vec<_>>().join("").trim().to_string())
        .collect();

    links.iter().take(5).enumerate().map(|(i, (url, title))| {
        SearchResult {
            title: title.clone(),
            url: url.clone(),
            description: snippets.get(i).cloned().unwrap_or_default(),
            page_content: None,
        }
    }).collect()
}

fn parse_full_html(html: &str) -> Vec<SearchResult> {
    let document = Html::parse_document(html);
    let link_sel = Selector::parse("a.result__a").unwrap();
    let snippet_sel = Selector::parse("a.result__snippet").unwrap();

    let links: Vec<(String, String)> = document
        .select(&link_sel)
        .filter_map(|el| {
            let raw_url = el.value().attr("href")?.to_string();
            let title = el.text().collect::<Vec<_>>().join("").trim().to_string();

            let url = if let Some(pos) = raw_url.find("uddg=") {
                let encoded = &raw_url[pos + 5..];
                let end = encoded.find('&').unwrap_or(encoded.len());
                urlencoding::decode(&encoded[..end])
                    .unwrap_or_else(|_| encoded[..end].to_string().into())
                    .into_owned()
            } else {
                raw_url
            };

            if url.starts_with("http") && !title.is_empty() { Some((url, title)) } else { None }
        })
        .collect();

    let snippets: Vec<String> = document
        .select(&snippet_sel)
        .map(|el| el.text().collect::<Vec<_>>().join("").trim().to_string())
        .collect();

    links.iter().take(5).enumerate().map(|(i, (url, title))| {
        SearchResult {
            title: title.clone(),
            url: url.clone(),
            description: snippets.get(i).cloned().unwrap_or_default(),
            page_content: None,
        }
    }).collect()
}

async fn search_duckduckgo(client: &reqwest::Client, query: &str) -> Result<Vec<SearchResult>, String> {
    // Try lite endpoint first
    let params = [("q", query)];
    let res = client
        .post("https://lite.duckduckgo.com/lite/")
        .form(&params)
        .send()
        .await
        .map_err(|e| format!("DuckDuckGo request failed: {}", e))?;

    if res.status().is_success() {
        let html = res.text().await.map_err(|e| format!("Failed to read response: {}", e))?;
        let results = parse_lite_html(&html);
        if !results.is_empty() {
            return Ok(results);
        }
    }

    // Fallback to full HTML endpoint
    let params = [("q", query)];
    let res = client
        .post("https://html.duckduckgo.com/html/")
        .form(&params)
        .send()
        .await
        .map_err(|e| format!("DuckDuckGo request failed: {}", e))?;

    if !res.status().is_success() {
        return Err(format!("DuckDuckGo search error: {}", res.status()));
    }

    let html = res.text().await.map_err(|e| format!("Failed to read response: {}", e))?;
    Ok(parse_full_html(&html))
}

async fn search_brave(query: &str, api_key: &str) -> Result<Vec<SearchResult>, String> {
    let client = reqwest::Client::new();
    let url = format!(
        "https://api.search.brave.com/res/v1/web/search?q={}&count=5&safesearch=moderate",
        urlencoding::encode(query)
    );

    let res = client
        .get(&url)
        .header("Accept", "application/json")
        .header("X-Subscription-Token", api_key)
        .send()
        .await
        .map_err(|e| format!("Brave Search request failed: {}", e))?;

    if !res.status().is_success() {
        return Err(format!("Brave Search error: {}", res.status()));
    }

    let data: serde_json::Value = res.json().await.map_err(|e| format!("Failed to parse response: {}", e))?;

    let results = data["web"]["results"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .take(5)
                .filter_map(|r| {
                    let title = r["title"].as_str()?.to_string();
                    let url = r["url"].as_str()?.to_string();
                    let description = r["description"]
                        .as_str()
                        .or_else(|| r["extra_snippets"].get(0)?.as_str())
                        .unwrap_or("")
                        .to_string();
                    if url.is_empty() { return None; }
                    Some(SearchResult { title, url, description, page_content: None })
                })
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    Ok(results)
}

async fn search_searxng(query: &str, endpoint: &str) -> Result<Vec<SearchResult>, String> {
    let client = reqwest::Client::new();
    let base = endpoint.trim_end_matches('/');
    let url = format!(
        "{}/search?q={}&format=json&engines=google,bing,duckduckgo",
        base,
        urlencoding::encode(query)
    );

    let res = client
        .get(&url)
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("SearXNG request failed: {}", e))?;

    if !res.status().is_success() {
        return Err(format!("SearXNG error: {}", res.status()));
    }

    let data: serde_json::Value = res.json().await.map_err(|e| format!("Failed to parse response: {}", e))?;

    let results = data["results"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .take(5)
                .filter_map(|r| {
                    let title = r["title"].as_str()?.to_string();
                    let url = r["url"].as_str()?.to_string();
                    let description = r["content"]
                        .as_str()
                        .or_else(|| r["description"].as_str())
                        .unwrap_or("")
                        .to_string();
                    if url.is_empty() { return None; }
                    Some(SearchResult { title, url, description, page_content: None })
                })
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    Ok(results)
}
