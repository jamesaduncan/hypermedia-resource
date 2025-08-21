
/**
 * Represents an HTTP resource with support for DOM selectors and various HTTP methods
 * @class Resource
 */
class Resource {
    /**
     * Creates a new Resource instance
     * @constructor
     * @param {string} url - The URL of the resource (absolute or relative)
     * @throws {Error} Throws an error if URL is not provided
     */
    constructor(url) {
        if (!url) {
            throw new Error('URL is required');
        }

        const propertyDescriptor = {
            enumerable: false,
            configurable: false,
            writable: false
        }

        if ( url.match(/^\w+:\/\//) ) {
            // it is a valid URL so we don't need to provide a base
            propertyDescriptor.value = new URL( url );
        } else {
            propertyDescriptor.value = new URL( url, window.document.baseURI );
        }

        Object.defineProperty(this, 'url', propertyDescriptor);
    }

    /**
     * Checks if the URL hash contains a selector pattern
     * @private
     * @returns {boolean} True if hash starts with '#(selector=', false otherwise
     */
    get #hasSelectorHash() {
        // Check if the hash is a selector hash
        // this would look like #(selector=...)
        return this.url.hash.startsWith('#(selector=');
    }

    /**
     * Extracts the selector from the URL hash
     * @returns {string|null} The selector string, hash without '#', or null if no hash
     */
    get selector() {
        if ( this.url.hash ) {
            if ( this.#hasSelectorHash ) {
                // Extract the selector from the hash
                const match = this.url.hash.match(/#\(selector=(.+?)\)/);
                return match ? match[1] : null;
            } else {
                return this.url.hash;
            }
        }
        return null;
    }

    /**
     * Executes an HTTP request with the specified method
     * @async
     * @param {string} method - The HTTP method to use (GET, POST, PUT, DELETE, etc.)
     * @param {Object} [options={}] - Fetch API options
     * @returns {Promise<Response>} The fetch Response object
     * @throws {Error} Throws an error for non-OK HTTP responses
     */
    async useMethod(method, options = {}) {
        options.method = method;

        const theUrl = this.url;
        const selector = this.selector;
        if (selector) {
            options.headers = options.headers || {};
            options.headers['Range'] = `selector=${selector}`;
            theUrl.hash = ''; // Clear the hash for the request
        }

        const httpError = (r) => { 
            return new Error(`HTTP error: ${r.status} ${r.statusText}`);
        }

        //console.log(`Going to fetch ${theUrl} with method ${method} and options`, options);

        const response = await fetch(theUrl, options);
        if (!response.ok) {
            if ( response.status == 416 && selector ) {
                const ranges = response.headers.get('accept-ranges');
                if ( ranges && !ranges.match(/selector/) ) {
                    // the server is not DOM-aware, but we made a DOM-aware request. Retry without the selector in the Range header.
                    delete options.headers['Range'];
                    const retry = await fetch(theUrl, options);
                    if ( retry.ok ) {
                        const bodyText = await retry.text();
                        const dom = new DOMParser().parseFromString( bodyText, "text/html" );
                        const data = dom.querySelector(selector);
                        return new Response( data.innerHTML, {
                            status: retry.status,
                            statusText: retry.statusText,
                            headers: retry.headers
                        });
                    }
                }
            }
        }

        return response;
    }

    /**
     * Performs a GET request to the resource
     * @param {Object} [options={}] - Fetch API options
     * @returns {Promise<Response>} The fetch Response object
     */
    GET(options = {}) {
        return this.useMethod('GET', options);
    }

    /**
     * Prepares the request body for transmission
     * @private
     * @param {Node|Object|string} body - The body to prepare
     * @returns {Object} Object containing prepared body and MIME type
     */
    #prepareBody( body ) {
        if ( body instanceof Node ) {
            const serializer = new XMLSerializer();
            const serialized = serializer.serializeToString(body); //.replace(/xmlns="[^"]"/, ``);
            return { body: serialized, 'mime': 'text/html' };
        } else if ( typeof body === 'object' ) {
            return { body: JSON.stringify(body), 'mime': 'application/json' };
        }
        return { body, mime: 'text/plain' };
    }

    /**
     * Performs a PUT request to the resource
     * @param {Node|Object|string} rawBody - The request body
     * @param {Object} [options={}] - Fetch API options
     * @returns {Promise<Response>} The fetch Response object
     */
    PUT(rawBody, options = {}) {
        const { body, mime } = this.#prepareBody(rawBody);

        options.body = body;
        options.headers = new Headers(options.headers || { 'Content-Type': mime });
        
        return this.useMethod('PUT', options);
    }

    /**
     * Performs a POST request to the resource
     * @param {Node|Object|string} body - The request body
     * @param {Object} [options={}] - Fetch API options
     * @returns {Promise<Response>} The fetch Response object
     */
    POST(body, options = {}) {
        if ( body instanceof Node ) {
            const serializer = new XMLSerializer();
            body = serializer.serializeToString(body);
        }

        options.body = body;

        return this.useMethod('POST', options);
    }

    /**
     * Performs a DELETE request to the resource
     * @param {Object} [options={}] - Fetch API options
     * @returns {Promise<Response>} The fetch Response object
     */
    DELETE(options = {}) {
        return this.useMethod('DELETE', options);
    }
}

export { Resource };
export default Resource;

window.Resource = Resource;