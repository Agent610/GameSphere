import { useEffect, useState } from "react";
import apiRequest from "../../utils/api.js";

function NewsPanel() {
  const [news, setNews] = useState([]);

  useEffect(() => {
    async function fetchNews() {
      try {
        const data = await apiRequest("/api/news");
        setNews(data.items);
      } catch (error) {
        console.error("Failed to load news:", error);
      }
    }

    fetchNews();
  }, []);

  return (
    <section className="news-panel">
      <h2>Gaming News</h2>

      {news.map((article) => (
        <article key={article.url} className="news-card">
          <h3>{article.title}</h3>

          {article.imageUrl && (
            <img src={article.imageUrl} alt={article.title} />
          )}

          {article.summary && <p>{article.summary}</p>}

          {article.publishedAt && (
            <p>
              Published: {new Date(article.publishedAt).toLocaleDateString()}
            </p>
          )}
          <p>Source: {article.source}</p>

          <a href={article.url} target="_blank" rel="noreferrer">
            Read More
          </a>
        </article>
      ))}
    </section>
  );
}

export default NewsPanel;
